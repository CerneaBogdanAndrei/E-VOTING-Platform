package ro.udjg.evoting.nfc

import android.app.KeyguardManager
import android.content.Context
import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyPermanentlyInvalidatedException
import android.security.keystore.KeyProperties
import android.security.keystore.UserNotAuthenticatedException
import android.util.Base64
import android.view.WindowManager
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.security.KeyFactory
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.PrivateKey
import java.security.spec.MGF1ParameterSpec
import java.security.spec.X509EncodedKeySpec
import javax.crypto.Cipher
import javax.crypto.spec.OAEPParameterSpec
import javax.crypto.spec.PSource

/**
 * Protecțiile aplicației care țin de Android, fără biblioteci native terțe:
 *
 *  - FLAG_SECURE, pornit și oprit pe ecranele sensibile (CNP-ul și profilul, votul, confirmarea și chitanța):
 *    ecranul nu apare în capturi, înregistrări sau în lista aplicațiilor recente.
 *  - „Seiful” cheilor de vot: o pereche RSA-2048 în Android Keystore (cheia privată nu iese niciodată din
 *    hardware), care se poate folosi doar după deblocarea telefonului (amprentă puternică sau PIN/model), timp de
 *    câteva zeci de secunde (`setUserAuthenticationRequired`). Cheia secretă de vot a fiecărui scrutin se
 *    criptează (RSA-OAEP) cu cheia publică, ceea ce nu cere deblocare; se decriptează doar după deblocare.
 *    Cheia nu se invalidează când se adaugă o amprentă (`setInvalidatedByBiometricEnrollment(false)`), dar Android o
 *    invalidează dacă blocarea ecranului e scoasă: atunci decriptarea întoarce codul KEY_INVALIDATED.
 */
class EvotingSecurityModule : Module() {
  companion object {
    private const val ALIAS = "evoting.vault"
    private const val KEYSTORE = "AndroidKeyStore"
    private const val TRANSFORMATION = "RSA/ECB/OAEPPadding"

    // OAEP cu SHA-256 și MGF1 cu SHA-1: combinația pe care Android Keystore o suportă pe toate versiunile
    private val OAEP = OAEPParameterSpec("SHA-256", "MGF1", MGF1ParameterSpec.SHA1, PSource.PSpecified.DEFAULT)
  }

  override fun definition() = ModuleDefinition {
    Name("EvotingSecurity")

    // FLAG_SECURE pe fereastra aplicației (pe firul interfeței)
    Function("setSecureScreen") { on: Boolean ->
      val activity = appContext.currentActivity ?: return@Function false
      activity.runOnUiThread {
        if (on) activity.window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        else activity.window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
      }
      true
    }

    // Seiful merge doar pe un telefon cu blocarea ecranului pusă (altfel Keystore refuză cheile cu autentificare)
    Function("vaultSupported") {
      val context = appContext.reactContext ?: return@Function false
      val keyguard = context.getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
      keyguard.isDeviceSecure
    }

    Function("vaultHasKey") {
      keyStore().containsAlias(ALIAS)
    }

    // O pereche nouă (cea veche, dacă există, se șterge): folosibilă `validitySeconds` după deblocare
    Function("vaultCreateKey") { validitySeconds: Int ->
      val store = keyStore()
      if (store.containsAlias(ALIAS)) store.deleteEntry(ALIAS)
      val builder = KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_DECRYPT)
        .setKeySize(2048)
        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_RSA_OAEP)
        .setDigests(KeyProperties.DIGEST_SHA256, KeyProperties.DIGEST_SHA1)
        .setUserAuthenticationRequired(true)
        .setInvalidatedByBiometricEnrollment(false)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        builder.setUserAuthenticationParameters(validitySeconds, KeyProperties.AUTH_BIOMETRIC_STRONG or KeyProperties.AUTH_DEVICE_CREDENTIAL)
      } else {
        @Suppress("DEPRECATION")
        builder.setUserAuthenticationValidityDurationSeconds(validitySeconds)
      }
      val generator = KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_RSA, KEYSTORE)
      generator.initialize(builder.build())
      generator.generateKeyPair()
      true
    }

    Function("vaultDeleteKey") {
      val store = keyStore()
      if (store.containsAlias(ALIAS)) store.deleteEntry(ALIAS)
      true
    }

    // Criptarea cu cheia publică: nu cere deblocare (cheia publică nu e protejată)
    Function("vaultSeal") { plaintext: String ->
      val certificate = keyStore().getCertificate(ALIAS) ?: throw CodedException("NO_KEY", "Seiful cheilor de vot nu există pe acest telefon", null)
      // o copie „obișnuită” a cheii publice, ca orice furnizor criptografic s-o poată folosi
      val publicKey = KeyFactory.getInstance("RSA").generatePublic(X509EncodedKeySpec(certificate.publicKey.encoded))
      val cipher = Cipher.getInstance(TRANSFORMATION)
      cipher.init(Cipher.ENCRYPT_MODE, publicKey, OAEP)
      Base64.encodeToString(cipher.doFinal(plaintext.toByteArray(Charsets.UTF_8)), Base64.NO_WRAP)
    }

    // Decriptarea cu cheia privată din Keystore: doar la puțin timp după deblocarea telefonului
    AsyncFunction("vaultUnseal") { sealed: String ->
      val store = keyStore()
      val privateKey = store.getKey(ALIAS, null) as? PrivateKey ?: throw CodedException("NO_KEY", "Seiful cheilor de vot nu există pe acest telefon", null)
      try {
        val cipher = keystoreCipher()
        cipher.init(Cipher.DECRYPT_MODE, privateKey, OAEP)
        String(cipher.doFinal(Base64.decode(sealed, Base64.NO_WRAP)), Charsets.UTF_8)
      } catch (e: Exception) {
        throw when {
          causedBy<KeyPermanentlyInvalidatedException>(e) ->
            CodedException("KEY_INVALIDATED", "Cheia seifului a fost invalidată de Android (blocarea ecranului a fost scoasă sau schimbată)", e)
          causedBy<UserNotAuthenticatedException>(e) -> CodedException("AUTH_REQUIRED", "Deblochează telefonul ca să folosești cheia de vot", e)
          else -> CodedException("VAULT_FAILED", e.message ?: e.javaClass.simpleName, e)
        }
      }
    }
  }

  private fun keyStore(): KeyStore = KeyStore.getInstance(KEYSTORE).apply { load(null) }

  /**
   * Cifrul care lucrează cu cheile din Keystore. Modulul NFC pune BouncyCastle primul în lista furnizorilor, iar
   * BouncyCastle nu poate folosi o cheie din Keystore; furnizorul Keystore-ului se cere deci explicit.
   */
  private fun keystoreCipher(): Cipher =
    try {
      Cipher.getInstance(TRANSFORMATION, "AndroidKeyStoreBCWorkaround")
    } catch (e: Exception) {
      Cipher.getInstance(TRANSFORMATION)
    }

  private inline fun <reified T : Throwable> causedBy(e: Throwable): Boolean {
    var current: Throwable? = e
    while (current != null) {
      if (current is T) return true
      current = current.cause
    }
    return false
  }
}
