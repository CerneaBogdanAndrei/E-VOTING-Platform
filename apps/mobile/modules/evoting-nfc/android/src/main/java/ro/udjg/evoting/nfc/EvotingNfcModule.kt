package ro.udjg.evoting.nfc

import android.nfc.NfcAdapter
import android.nfc.Tag
import android.nfc.tech.IsoDep
import android.os.Bundle
import android.util.Base64
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import net.sf.scuba.smartcards.CardService
import org.bouncycastle.jce.provider.BouncyCastleProvider
import org.jmrtd.PACEKeySpec
import org.jmrtd.PassportService
import org.jmrtd.lds.CardAccessFile
import org.jmrtd.lds.PACEInfo
import org.jmrtd.lds.SODFile
import org.jmrtd.lds.SecurityInfo
import org.jmrtd.lds.icao.DG14File
import org.jmrtd.lds.icao.DG15File
import org.jmrtd.protocol.ReadBinaryAPDUSender
import java.io.ByteArrayInputStream
import java.security.SecureRandom
import java.security.Security

/**
 * Citirea cărții electronice de identitate (CEI) prin NFC, cu JMRTD:
 * canal securizat PACE pe baza CAN-ului, apoi DG1 (MRZ-ul) și SOD (hash-urile
 * semnate de stat). Poza (DG2) nu se citește. Verificarea semnăturii (Passive
 * Authentication) se face pe server, nu aici: o aplicație modificată ar putea
 * pretinde orice.
 *
 * Apoi protecția împotriva cipurilor copiate (ICAO 9303, partea 11), dacă cipul o oferă:
 *   - Active Authentication (DG15): cipul semnează (INTERNAL AUTHENTICATE) o provocare de 8 octeți; semnătura pleacă
 *     la server. La înscrierea într-un scrutin „doar NFC”, provocarea o dă serverul (`challenge`), chiar înaintea
 *     citirii, deci o semnătură veche nu poate fi refolosită; la crearea profilului, o alege telefonul;
 *   - Chip Authentication (DG14): schimb de chei cu cheia statică a cipului, apoi o citire cu cheile noi,
 *     comparată cu DG1 citit înainte; doar cipul original are cheia privată care le dă.
 * Un eșec aici nu oprește citirea: datele (DG1, SOD) sunt deja citite, iar rezultatul ajunge în `chip`.
 *
 * Nu se încearcă niciodată PIN-ul cardului: doar CAN-ul tipărit pe față.
 */
class EvotingNfcModule : Module() {
  private var pending: Promise? = null

  override fun definition() = ModuleDefinition {
    Name("EvotingNfc")

    OnCreate {
      // Android vine cu o versiune redusă a BouncyCastle; PACE pe curbe eliptice cere varianta completă.
      Security.removeProvider("BC")
      Security.insertProviderAt(BouncyCastleProvider(), 1)
    }

    Function("isSupported") {
      val activity = appContext.currentActivity ?: return@Function false
      NfcAdapter.getDefaultAdapter(activity) != null
    }

    Function("isEnabled") {
      val activity = appContext.currentActivity ?: return@Function false
      NfcAdapter.getDefaultAdapter(activity)?.isEnabled == true
    }

    // `challenge`: provocarea serverului pentru Active Authentication (8 octeți, base64) sau null (o alege telefonul)
    AsyncFunction("readDocument") { can: String, challenge: String?, promise: Promise ->
      if (!Regex("^\\d{6}$").matches(can)) {
        promise.reject(CodedException("INVALID_CAN", "CAN-ul are exact 6 cifre", null))
        return@AsyncFunction
      }
      val serverChallenge = try {
        challenge?.let { Base64.decode(it, Base64.DEFAULT) }
      } catch (e: IllegalArgumentException) {
        null
      }
      if (challenge != null && serverChallenge?.size != 8) {
        promise.reject(CodedException("INVALID_CHALLENGE", "Provocarea serverului trebuie să aibă 8 octeți", null))
        return@AsyncFunction
      }
      val activity = appContext.currentActivity
      val adapter = activity?.let { NfcAdapter.getDefaultAdapter(it) }
      if (activity == null || adapter == null) {
        promise.reject(CodedException("NFC_UNAVAILABLE", "Telefonul nu are NFC", null))
        return@AsyncFunction
      }
      pending?.reject(CodedException("CANCELLED", "O nouă citire a înlocuit-o pe cea veche", null))
      pending = promise
      val flags = NfcAdapter.FLAG_READER_NFC_A or NfcAdapter.FLAG_READER_NFC_B or NfcAdapter.FLAG_READER_SKIP_NDEF_CHECK
      val extras = Bundle().apply { putInt(NfcAdapter.EXTRA_READER_PRESENCE_CHECK_DELAY, 1000) }
      adapter.enableReaderMode(activity, { tag -> onTag(tag, can, serverChallenge) }, flags, extras)
    }

    Function("cancel") {
      pending?.reject(CodedException("CANCELLED", "Citire anulată", null))
      pending = null
      stopReader()
    }

    OnActivityEntersBackground {
      stopReader()
    }
  }

  private fun stopReader() {
    val activity = appContext.currentActivity ?: return
    NfcAdapter.getDefaultAdapter(activity)?.disableReaderMode(activity)
  }

  private fun b64(bytes: ByteArray): String = Base64.encodeToString(bytes, Base64.NO_WRAP)

  private fun readFile(service: PassportService, fid: Short): ByteArray =
    service.getInputStream(fid, PassportService.DEFAULT_MAX_BLOCKSIZE).use { it.readBytes() }

  private fun errorText(e: Throwable): String = (e.cause?.message ?: e.message ?: e.javaClass.simpleName).take(200)

  /**
   * Protecția anti-copiere, după ce DG1 și SOD au fost citite. Grupurile de date prezente se află din SOD
   * (lista hash-urilor semnate de stat). Întâi Active Authentication (merge pe canalul PACE), apoi Chip
   * Authentication, care schimbă cheile canalului.
   */
  private fun checkChip(
    service: PassportService,
    cardService: CardService,
    dg1: ByteArray,
    sod: ByteArray,
    pace: PACEInfo,
    serverChallenge: ByteArray?,
  ): Map<String, Any> {
    val result = mutableMapOf<String, Any>()
    result["pace"] = pace.protocolOIDString ?: pace.objectIdentifier
    val groups = try {
      SODFile(ByteArrayInputStream(sod)).dataGroupHashes.keys.sorted()
    } catch (e: Throwable) {
      emptyList()
    }
    result["dataGroups"] = groups

    // Active Authentication: cipul semnează 8 octeți cu cheia lui privată (ai serverului, dacă i-a dat; altfel
    // aleatori); serverul verifică semnătura cu cheia din DG15
    if (15 in groups) {
      try {
        val dg15 = readFile(service, PassportService.EF_DG15)
        result["dg15"] = b64(dg15)
        val publicKey = DG15File(ByteArrayInputStream(dg15)).publicKey
        val challenge = serverChallenge ?: ByteArray(8).also { SecureRandom().nextBytes(it) }
        val aa = service.doAA(publicKey, null, null, challenge)
        result["aaChallenge"] = b64(challenge)
        result["aaSignature"] = b64(aa.response)
        result["activeAuthentication"] = "done"
      } catch (e: Throwable) {
        result["activeAuthentication"] = "failed"
        result["aaError"] = errorText(e)
      }
    } else {
      result["activeAuthentication"] = "unsupported"
    }

    // Chip Authentication: chei noi din cheia statică a cipului (DG14); o citire cu ele dovedește cheia privată
    if (14 in groups) {
      try {
        val dg14Bytes = readFile(service, PassportService.EF_DG14)
        result["dg14"] = b64(dg14Bytes)
        val dg14 = DG14File(ByteArrayInputStream(dg14Bytes))
        val keyInfo = dg14.chipAuthenticationPublicKeyInfos.firstOrNull()
          ?: throw IllegalStateException("DG14 nu conține cheia publică pentru Chip Authentication")
        val caInfo = dg14.chipAuthenticationInfos.firstOrNull { it.keyId == keyInfo.keyId } ?: dg14.chipAuthenticationInfos.firstOrNull()
        // fără ChipAuthenticationInfo, ICAO cere varianta 1 cu 3DES
        val oid = caInfo?.objectIdentifier
          ?: if (keyInfo.objectIdentifier == SecurityInfo.ID_PK_ECDH) SecurityInfo.ID_CA_ECDH_3DES_CBC_CBC else SecurityInfo.ID_CA_DH_3DES_CBC_CBC
        service.doEACCA(keyInfo.keyId, oid, keyInfo.objectIdentifier, keyInfo.subjectPublicKey)
        // citire directă (fără memoria JMRTD) prin canalul cu cheile noi: o copie fără cheia privată n-ar putea răspunde
        val sender = ReadBinaryAPDUSender(cardService)
        sender.sendSelectFile(service.wrapper, PassportService.EF_DG1)
        val head = sender.sendReadBinary(service.wrapper, 0, 0, minOf(16, dg1.size), false, false)
        if (head == null || !head.contentEquals(dg1.copyOfRange(0, minOf(16, dg1.size)))) {
          throw IllegalStateException("cipul nu a răspuns corect cu cheile din Chip Authentication")
        }
        result["chipAuthentication"] = "ok"
        result["caProtocol"] = oid
      } catch (e: Throwable) {
        result["chipAuthentication"] = "failed"
        result["caError"] = errorText(e)
      }
    } else {
      result["chipAuthentication"] = "unsupported"
    }
    return result
  }

  private fun onTag(tag: Tag, can: String, serverChallenge: ByteArray?) {
    val promise = pending ?: return
    try {
      val isoDep = IsoDep.get(tag) ?: throw IllegalStateException("Cipul nu este un document ISO 14443-4")
      isoDep.timeout = 10_000
      val cardService = CardService.getInstance(isoDep)
      cardService.open()
      val service = PassportService(
        cardService,
        PassportService.NORMAL_MAX_TRANCEIVE_LENGTH,
        PassportService.DEFAULT_MAX_BLOCKSIZE,
        false,
        false,
      )
      service.open()

      // PACE cu CAN: parametrii vin din EF.CardAccess, singurul fișier citibil fără autentificare
      val cardAccess = CardAccessFile(service.getInputStream(PassportService.EF_CARD_ACCESS, PassportService.DEFAULT_MAX_BLOCKSIZE))
      val pace = cardAccess.securityInfos.filterIsInstance<PACEInfo>().firstOrNull()
        ?: throw IllegalStateException("Cipul nu anunță PACE în EF.CardAccess")
      try {
        service.doPACE(PACEKeySpec.createCANKey(can), pace.objectIdentifier, PACEInfo.toParameterSpec(pace.parameterId), pace.parameterId)
      } catch (e: Exception) {
        throw IllegalStateException("PACE a eșuat: verifică CAN-ul de pe fața buletinului", e)
      }
      service.sendSelectApplet(true)

      val dg1 = readFile(service, PassportService.EF_DG1)
      val sod = readFile(service, PassportService.EF_SOD)
      val chip = checkChip(service, cardService, dg1, sod, pace, serverChallenge)
      promise.resolve(
        mapOf(
          "dg1" to b64(dg1),
          "sod" to b64(sod),
          "chip" to chip,
        ),
      )
    } catch (e: Throwable) {
      promise.reject(CodedException("NFC_READ_FAILED", e.message ?: "Citirea cipului a eșuat; ține telefonul nemișcat și reîncearcă", e))
    } finally {
      pending = null
      stopReader()
    }
  }
}
