# Licențele componentelor terțe

Fișier generat de `node scripts/third-party-licenses.mjs`; nu se editează de mână (CI verifică să fie la zi). Proiectul însuși e sub licența MIT ([LICENSE](LICENSE)).

Conține: bibliotecile native ale aplicației Android, fonturile și 185 pachete npm folosite în producție (site 12, server 113, aplicația mobilă 68, unelte CLI 6). La aplicația mobilă sunt exact pachetele din bundle-ul ei (după harta sursă); la celelalte, dependențele de producție declarate.

## 1. Bibliotecile native ale aplicației Android

| Componentă | Versiune | Licență | Rol |
| --- | --- | --- | --- |
| [JMRTD](https://jmrtd.org) | 0.8.9 | LGPL-2.1-or-later | citirea cipului CEI (ICAO 9303: PACE, DG1, SOD, Active și Chip Authentication), în modulul evoting-nfc |
| [SCUBA (scuba-sc-android, scuba-smartcards)](https://scuba.sourceforge.net) | 0.0.27 | LGPL-2.1-or-later | legătura dintre JMRTD și NFC-ul Android (IsoDep) |
| [Bouncy Castle (bcprov-jdk18on)](https://www.bouncycastle.org) | 1.86 | MIT (Bouncy Castle Licence) | criptografia folosită de JMRTD (curbe brainpool, ECDH pentru PACE) |
| [Google ML Kit Text Recognition](https://developers.google.com/ml-kit/terms) | 16.0.1 | ML Kit Terms of Service | recunoașterea textului din zona MRZ, pe telefon, în modulul evoting-ocr |
| [AndroidX, Kotlin, OkHttp, Fresco, Hermes și celelalte biblioteci aduse de React Native și Expo](https://reactnative.dev) | – | Apache-2.0 / MIT | platforma aplicației Android |

**JMRTD și SCUBA** sunt sub GNU Lesser General Public License, versiunea 2.1 sau, la alegere, orice versiune ulterioară. Aplicația le folosește nemodificate, ca biblioteci separate (dependențe Gradle), iar sursele lor sunt publice la adresele de mai sus. Textul integral al licenței e în secțiunea 5.

**ML Kit** e distribuit de Google în condițiile [ML Kit Terms of Service](https://developers.google.com/ml-kit/terms); modelul de recunoaștere rulează doar pe telefon, fără rețea.

## 2. Fonturile

**Atkinson Hyperlegible Next și Atkinson Hyperlegible Mono**, OFL-1.1, în aplicație și pe site. Copyright 2020-2024 The Atkinson Hyperlegible Next Project Authors (https://github.com/googlefonts/atkinson-hyperlegible-next) Copyright 2020-2024 The Atkinson Hyperlegible Mono Project Authors (https://github.com/googlefonts/atkinson-hyperlegible-next-mono) Textul integral e în secțiunea 5.

## 3. Pachetele npm

| Pachet | Versiune | Licență | Folosit în |
| --- | --- | --- | --- |
| @borewit/text-codec | 0.2.2 | MIT | server |
| @expo-google-fonts/material-symbols | 0.4.51 | MIT AND Apache-2.0 | aplicația |
| @expo/cli | 57.0.32 | MIT | aplicația |
| @expo/metro-runtime | 57.0.17 | MIT | aplicația |
| @expo/ui | 57.0.26 | MIT | aplicația |
| @lukeed/csprng | 1.1.0 | MIT | server |
| @nestjs/common | 12.2.0 | MIT | server |
| @nestjs/core | 12.2.0 | MIT | server |
| @nestjs/platform-express | 12.2.0 | MIT | server |
| @nestjs/throttler | 6.7.1 | MIT | server |
| @noble/curves | 2.4.0 | MIT | aplicația, CLI, server, site |
| @noble/hashes | 2.4.0 | MIT | aplicația, CLI, server, site |
| @peculiar/utils | 4.1.0 | MIT | CLI, server, site |
| @radix-ui/react-compose-refs | 1.1.5 | MIT | aplicația |
| @radix-ui/react-slot | 1.5.0 | MIT | aplicația |
| @react-native-masked-view/masked-view | 0.3.2 | MIT | aplicația |
| @react-native/assets-registry | 0.86.3 | MIT | aplicația |
| @react-native/js-polyfills | 0.86.3 | MIT | aplicația |
| @react-native/normalize-colors | 0.86.3 | MIT | aplicația |
| @react-native/virtualized-lists | 0.86.3 | MIT | aplicația |
| @remix-run/route-pattern | 0.22.1 | MIT | site |
| @standard-schema/spec | 1.1.0 | MIT | server |
| @tokenizer/inflate | 0.4.1 | MIT | server |
| @tokenizer/token | 0.3.0 | MIT | server |
| @ungap/structured-clone | 1.4.0 | ISC | aplicația |
| abort-controller | 3.0.0 | MIT | aplicația |
| accepts | 2.0.0 | MIT | server |
| append-field | 1.0.0 | MIT | server |
| asn1js | 4.0.0 | BSD-3-Clause | CLI, server, site |
| base64-js | 1.5.1 | MIT | aplicația |
| body-parser | 2.4.0 | MIT | server |
| busboy | 1.6.0 | MIT | server |
| bytes | 3.1.2 | MIT | server |
| bytestreamjs | 3.0.0 | BSD-3-Clause | CLI, server, site |
| call-bind-apply-helpers | 1.0.2 | MIT | server |
| call-bound | 1.0.4 | MIT | server |
| color | 4.2.3 | MIT | aplicația |
| color-convert | 2.0.1 | MIT | aplicația |
| color-name | 1.1.4 | MIT | aplicația |
| color-string | 1.9.1 | MIT | aplicația |
| content-disposition | 2.0.1 | MIT | server |
| content-type | 2.1.0 | MIT | server |
| cookie | 0.7.2 | MIT | server |
| cookie-es | 3.1.1 | MIT | site |
| cookie-signature | 1.2.2 | MIT | server |
| cors | 2.8.6 | MIT | server |
| debug | 4.4.3 | MIT | server |
| decode-uri-component | 0.2.2 | MIT | aplicația |
| depd | 2.0.0 | MIT | server |
| dunder-proto | 1.0.1 | MIT | server |
| ee-first | 1.1.1 | MIT | server |
| encodeurl | 2.0.0 | MIT | server |
| es-define-property | 1.0.1 | MIT | server |
| es-errors | 1.3.0 | MIT | server |
| es-object-atoms | 1.1.2 | MIT | server |
| escape-html | 1.0.3 | MIT | server |
| escape-string-regexp | 4.0.0 | MIT | aplicația |
| etag | 1.8.1 | MIT | server |
| event-target-shim | 5.0.1 | MIT | aplicația |
| expo | 57.0.31 | MIT | aplicația |
| expo-application | 57.0.3 | MIT | aplicația |
| expo-asset | 57.0.20 | MIT | aplicația |
| expo-camera | 57.0.6 | MIT | aplicația |
| expo-clipboard | 57.0.2 | MIT | aplicația |
| expo-constants | 57.0.25 | MIT | aplicația |
| expo-crypto | 57.0.4 | MIT | aplicația |
| expo-file-system | 57.0.7 | MIT | aplicația |
| expo-font | 57.0.4 | MIT | aplicația |
| expo-glass-effect | 57.0.4 | MIT | aplicația |
| expo-linking | 57.0.13 | MIT | aplicația |
| expo-local-authentication | 57.0.3 | MIT | aplicația |
| expo-modules-core | 57.0.24 | MIT | aplicația |
| expo-notifications | 57.0.26 | MIT | aplicația |
| expo-router | 57.0.29 | MIT | aplicația |
| expo-secure-store | 57.0.4 | MIT | aplicația |
| expo-status-bar | 57.0.1 | MIT | aplicația |
| expo-symbols | 57.0.3 | MIT | aplicația |
| express | 5.3.0 | MIT | server |
| fast-deep-equal | 3.1.3 | MIT | aplicația |
| fast-safe-stringify | 2.1.1 | MIT | server |
| file-type | 22.1.1 | MIT | server |
| filter-obj | 1.1.0 | MIT | aplicația |
| finalhandler | 2.1.1 | MIT | server |
| flow-enums-runtime | 0.0.6 | MIT | aplicația |
| forwarded | 0.2.0 | MIT | server |
| fresh | 2.0.0 | MIT | server |
| function-bind | 1.1.2 | MIT | server |
| get-intrinsic | 1.3.0 | MIT | server |
| get-proto | 1.0.1 | MIT | server |
| gopd | 1.2.0 | MIT | server |
| has-symbols | 1.1.0 | MIT | server |
| hasown | 2.0.4 | MIT | server |
| helmet | 8.3.0 | MIT | server |
| http-errors | 2.0.1 | MIT | server |
| iconv-lite | 0.7.3 | MIT | server |
| ieee754 | 1.2.1 | BSD-3-Clause | server |
| inherits | 2.0.4 | ISC | server |
| invariant | 2.2.4 | MIT | aplicația |
| ipaddr.js | 1.9.1 | MIT | server |
| is-arrayish | 0.3.4 | MIT | aplicația |
| is-promise | 4.0.0 | MIT | server |
| iterare | 1.2.1 | ISC | server |
| load-esm | 1.0.3 | MIT | server |
| math-intrinsics | 1.1.0 | MIT | server |
| media-typer | 1.1.1 | MIT | server |
| memoize-one | 5.2.1 | MIT | aplicația |
| merge-descriptors | 2.0.0 | MIT | server |
| mime-db | 1.54.0 | MIT | server |
| mime-types | 3.0.2 | MIT | server |
| ms | 2.1.3 | MIT | server |
| multer | 2.5.0 | MIT | server |
| nanoid | 3.3.20 | MIT | aplicația |
| negotiator | 1.1.0 | MIT | server |
| nullthrows | 1.1.1 | MIT | aplicația |
| object-assign | 4.1.1 | MIT | server |
| object-inspect | 1.13.4 | MIT | server |
| on-finished | 2.4.2 | MIT | server |
| once | 1.4.0 | ISC | server |
| parseurl | 1.3.3 | MIT | server |
| path-to-regexp | 8.4.2 | MIT | server |
| pg | 8.23.1 | MIT | server |
| pg-connection-string | 2.14.1 | MIT | server |
| pg-int8 | 1.0.1 | ISC | server |
| pg-pool | 3.14.0 | MIT | server |
| pg-protocol | 1.16.1 | MIT | server |
| pg-types | 2.2.0 | MIT | server |
| pgpass | 1.0.5 | MIT | server |
| pkijs | 4.0.0 | BSD-3-Clause | CLI, server, site |
| postgres-array | 2.0.0 | MIT | server |
| postgres-bytea | 1.0.1 | MIT | server |
| postgres-date | 1.0.7 | MIT | server |
| postgres-interval | 1.2.0 | MIT | server |
| promise | 8.3.0 | MIT | aplicația |
| proxy-addr | 2.0.8 | MIT | server |
| qs | 6.16.1 | BSD-3-Clause | server |
| query-string | 7.1.3 | MIT | aplicația |
| range-parser | 1.3.0 | MIT | server |
| raw-body | 3.0.2 | MIT | server |
| react | 19.2.3 | MIT | aplicația |
| react | 19.3.1 | MIT | site |
| react-dom | 19.3.1 | MIT | site |
| react-freeze | 1.0.4 | MIT | aplicația |
| react-is | 19.3.1 | MIT | aplicația |
| react-native | 0.86.3 | MIT | aplicația |
| react-native-safe-area-context | 5.7.0 | MIT | aplicația |
| react-native-screens | 4.26.2 | MIT | aplicația |
| react-native-worklets | 0.13.1 | MIT | aplicația |
| react-router | 8.5.3 | MIT | site |
| reflect-metadata | 0.2.2 | Apache-2.0 | server |
| regenerator-runtime | 0.13.11 | MIT | aplicația |
| router | 2.2.0 | MIT | server |
| rxjs | 7.8.2 | Apache-2.0 | server |
| safer-buffer | 2.1.2 | MIT | server |
| scheduler | 0.27.0 | MIT | aplicația |
| scheduler | 0.28.0 | MIT | site |
| send | 1.2.1 | MIT | server |
| serve-static | 2.2.1 | MIT | server |
| setprototypeof | 1.2.0 | ISC | server |
| side-channel | 1.1.1 | MIT | server |
| side-channel-list | 1.0.1 | MIT | server |
| side-channel-map | 1.0.1 | MIT | server |
| side-channel-weakmap | 1.0.2 | MIT | server |
| simple-swizzle | 0.2.4 | MIT | aplicația |
| split-on-first | 1.1.0 | MIT | aplicația |
| split2 | 4.2.0 | ISC | server |
| stacktrace-parser | 0.1.11 | MIT | aplicația |
| standard-navigation | 0.0.5 | MIT | aplicația |
| statuses | 2.0.2 | MIT | server |
| streamsearch | 1.1.0 | MIT | server |
| strict-uri-encode | 2.0.0 | MIT | aplicația |
| strtok3 | 10.6.2 | MIT | server |
| toidentifier | 1.0.1 | MIT | server |
| token-types | 6.1.2 | MIT | server |
| tslib | 2.8.1 | 0BSD | server |
| type-is | 1.6.18 | MIT | server |
| type-is | 2.1.0 | MIT | server |
| uid | 2.0.2 | MIT | server |
| uint8array-extras | 1.6.0 | MIT | server |
| unpipe | 1.0.0 | MIT | server |
| vary | 1.1.2 | MIT | server |
| warn-once | 0.1.1 | MIT | aplicația |
| whatwg-fetch | 3.6.20 | MIT | aplicația |
| whatwg-url-minimum | 0.1.2 | MIT | aplicația |
| wrappy | 1.0.2 | ISC | server |
| xtend | 4.0.2 | MIT | server |

## 4. Notele de drepturi de autor ale pachetelor npm

Așa cum apar în fișierul de licență al fiecărui pachet. Textul licenței fiecăruia e cel standard, din secțiunea 5.

- **@borewit/text-codec@0.2.2** (MIT): Copyright © 2025 Borewit
- **@expo-google-fonts/material-symbols@0.4.51** (MIT AND Apache-2.0): Copyright (c) 2020 Expo
- **@expo/cli@57.0.32** (MIT): Copyright (c) 2015-present 650 Industries, Inc. (aka Expo)
- **@expo/metro-runtime@57.0.17** (MIT): Copyright (c) 2015-present 650 Industries, Inc. (aka Expo)
- **@expo/ui@57.0.26** (MIT): pachetul nu are fișier de licență
- **@lukeed/csprng@1.1.0** (MIT): Copyright (c) Luke Edwards <luke.edwards05@gmail.com> (lukeed.com)
- **@nestjs/common@12.2.0** (MIT): Copyright (c) 2017-present Kamil Mysliwiec <https://kamilmysliwiec.com>
- **@nestjs/core@12.2.0** (MIT): Copyright (c) 2017-present Kamil Mysliwiec <https://kamilmysliwiec.com>
- **@nestjs/platform-express@12.2.0** (MIT): Copyright (c) 2017-present Kamil Mysliwiec <https://kamilmysliwiec.com>
- **@nestjs/throttler@6.7.1** (MIT): Copyright 2019-2024 Jay McDoniel, contributors
- **@noble/curves@2.4.0** (MIT): Copyright (c) 2022 Paul Miller (https://paulmillr.com)
- **@noble/hashes@2.4.0** (MIT): Copyright (c) 2022 Paul Miller (https://paulmillr.com)
- **@peculiar/utils@4.1.0** (MIT): Copyright (c) 2017-2026 Peculiar Ventures, LLC
- **@radix-ui/react-compose-refs@1.1.5** (MIT): Copyright (c) 2022 WorkOS
- **@radix-ui/react-slot@1.5.0** (MIT): Copyright (c) 2022 WorkOS
- **@react-native-masked-view/masked-view@0.3.2** (MIT): Copyright (c) 2015-present, Facebook, Inc.
- **@react-native/assets-registry@0.86.3** (MIT): pachetul nu are fișier de licență
- **@react-native/js-polyfills@0.86.3** (MIT): pachetul nu are fișier de licență
- **@react-native/normalize-colors@0.86.3** (MIT): pachetul nu are fișier de licență
- **@react-native/virtualized-lists@0.86.3** (MIT): pachetul nu are fișier de licență
- **@remix-run/route-pattern@0.22.1** (MIT): Copyright (c) 2025 Shopify Inc.
- **@standard-schema/spec@1.1.0** (MIT): Copyright (c) 2024 Colin McDonnell
- **@tokenizer/inflate@0.4.1** (MIT): Copyright (c) 2024, Borewit
- **@tokenizer/token@0.3.0** (MIT): pachetul nu are fișier de licență
- **@ungap/structured-clone@1.4.0** (ISC): Copyright (c) 2021, Andrea Giammarchi, @WebReflection
- **abort-controller@3.0.0** (MIT): Copyright (c) 2017 Toru Nagashima
- **accepts@2.0.0** (MIT): Copyright (c) 2014 Jonathan Ong <me@jongleberry.com> / Copyright (c) 2015 Douglas Christopher Wilson <doug@somethingdoug.com>
- **append-field@1.0.0** (MIT): Copyright (c) 2015 Linus Unnebäck
- **asn1js@4.0.0** (BSD-3-Clause): Copyright (c) 2014, GMO GlobalSign / Copyright (c) 2015-2022, Peculiar Ventures
- **base64-js@1.5.1** (MIT): Copyright (c) 2014 Jameson Little
- **body-parser@2.4.0** (MIT): Copyright (c) 2014 Jonathan Ong <me@jongleberry.com> / Copyright (c) 2014-2015 Douglas Christopher Wilson <doug@somethingdoug.com>
- **busboy@1.6.0** (MIT): fără notă de copyright în fișierul de licență
- **bytes@3.1.2** (MIT): Copyright (c) 2012-2014 TJ Holowaychuk <tj@vision-media.ca> / Copyright (c) 2015 Jed Watson <jed.watson@me.com>
- **bytestreamjs@3.0.0** (BSD-3-Clause): Copyright (c) 2016-2022, Peculiar Ventures
- **call-bind-apply-helpers@1.0.2** (MIT): Copyright (c) 2024 Jordan Harband
- **call-bound@1.0.4** (MIT): Copyright (c) 2024 Jordan Harband
- **color@4.2.3** (MIT): Copyright (c) 2012 Heather Arthur
- **color-convert@2.0.1** (MIT): Copyright (c) 2011-2016 Heather Arthur <fayearthur@gmail.com>
- **color-name@1.1.4** (MIT): Copyright (c) 2015 Dmitry Ivanov
- **color-string@1.9.1** (MIT): Copyright (c) 2011 Heather Arthur <fayearthur@gmail.com>
- **content-disposition@2.0.1** (MIT): Copyright (c) 2014-2017 Douglas Christopher Wilson
- **content-type@2.1.0** (MIT): Copyright (c) 2015 Douglas Christopher Wilson
- **cookie@0.7.2** (MIT): Copyright (c) 2012-2014 Roman Shtylman <shtylman@gmail.com> / Copyright (c) 2015 Douglas Christopher Wilson <doug@somethingdoug.com>
- **cookie-es@3.1.1** (MIT): Copyright (c) 2012-2014 Roman Shtylman <shtylman@gmail.com> / Copyright (c) 2015 Douglas Christopher Wilson <doug@somethingdoug.com> / Copyright (c) 2015 Nathan Friedly <nathan@nfriedly.com> (http://nfriedly.com/)
- **cookie-signature@1.2.2** (MIT): Copyright (c) 2012–2024 LearnBoost <tj@learnboost.com> and other contributors;
- **cors@2.8.6** (MIT): Copyright (c) 2013 Troy Goode <troygoode@gmail.com>
- **debug@4.4.3** (MIT): Copyright (c) 2014-2017 TJ Holowaychuk <tj@vision-media.ca> / Copyright (c) 2018-2021 Josh Junon
- **decode-uri-component@0.2.2** (MIT): Copyright (c) 2017, Sam Verschueren <sam.verschueren@gmail.com> (github.com/SamVerschueren)
- **depd@2.0.0** (MIT): Copyright (c) 2014-2018 Douglas Christopher Wilson
- **dunder-proto@1.0.1** (MIT): Copyright (c) 2024 ECMAScript Shims
- **ee-first@1.1.1** (MIT): Copyright (c) 2014 Jonathan Ong me@jongleberry.com
- **encodeurl@2.0.0** (MIT): Copyright (c) 2016 Douglas Christopher Wilson
- **es-define-property@1.0.1** (MIT): Copyright (c) 2024 Jordan Harband
- **es-errors@1.3.0** (MIT): Copyright (c) 2024 Jordan Harband
- **es-object-atoms@1.1.2** (MIT): Copyright (c) 2024 Jordan Harband
- **escape-html@1.0.3** (MIT): Copyright (c) 2012-2013 TJ Holowaychuk / Copyright (c) 2015 Andreas Lubbe / Copyright (c) 2015 Tiancheng "Timothy" Gu
- **escape-string-regexp@4.0.0** (MIT): Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (https://sindresorhus.com)
- **etag@1.8.1** (MIT): Copyright (c) 2014-2016 Douglas Christopher Wilson
- **event-target-shim@5.0.1** (MIT): Copyright (c) 2015 Toru Nagashima
- **expo@57.0.31** (MIT): Copyright (c) 2015-present 650 Industries, Inc. (aka Expo)
- **expo-application@57.0.3** (MIT): Copyright (c) 2015-present 650 Industries, Inc. (aka Expo)
- **expo-asset@57.0.20** (MIT): Copyright (c) 2015-present 650 Industries, Inc. (aka Expo)
- **expo-camera@57.0.6** (MIT): Copyright (c) 2015-present 650 Industries, Inc. (aka Expo)
- **expo-clipboard@57.0.2** (MIT): Copyright (c) 2015-present 650 Industries, Inc. (aka Expo)
- **expo-constants@57.0.25** (MIT): Copyright (c) 2015-present 650 Industries, Inc. (aka Expo)
- **expo-crypto@57.0.4** (MIT): Copyright (c) 2015-present 650 Industries, Inc. (aka Expo)
- **expo-file-system@57.0.7** (MIT): Copyright (c) 2015-present 650 Industries, Inc. (aka Expo)
- **expo-font@57.0.4** (MIT): Copyright (c) 2015-present 650 Industries, Inc. (aka Expo)
- **expo-glass-effect@57.0.4** (MIT): Copyright (c) 2015-present 650 Industries, Inc. (aka Expo)
- **expo-linking@57.0.13** (MIT): Copyright (c) 2015-present 650 Industries, Inc. (aka Expo)
- **expo-local-authentication@57.0.3** (MIT): Copyright (c) 2015-present 650 Industries, Inc. (aka Expo)
- **expo-modules-core@57.0.24** (MIT): Copyright (c) 2015-present 650 Industries, Inc. (aka Expo)
- **expo-notifications@57.0.26** (MIT): Copyright (c) 2015-present 650 Industries, Inc. (aka Expo)
- **expo-router@57.0.29** (MIT): pachetul nu are fișier de licență
- **expo-secure-store@57.0.4** (MIT): Copyright (c) 2015-present 650 Industries, Inc. (aka Expo)
- **expo-status-bar@57.0.1** (MIT): Copyright (c) 2015-present 650 Industries, Inc. (aka Expo)
- **expo-symbols@57.0.3** (MIT): Copyright (c) 2015-present 650 Industries, Inc. (aka Expo)
- **express@5.3.0** (MIT): Copyright (c) 2009-2014 TJ Holowaychuk <tj@vision-media.ca> / Copyright (c) 2013-2014 Roman Shtylman <shtylman+expressjs@gmail.com> / Copyright (c) 2014-2015 Douglas Christopher Wilson <doug@somethingdoug.com>
- **fast-deep-equal@3.1.3** (MIT): Copyright (c) 2017 Evgeny Poberezkin
- **fast-safe-stringify@2.1.1** (MIT): Copyright (c) 2016 David Mark Clements / Copyright (c) 2017 David Mark Clements & Matteo Collina / Copyright (c) 2018 David Mark Clements, Matteo Collina & Ruben Bridgewater
- **file-type@22.1.1** (MIT): Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (https://sindresorhus.com)
- **filter-obj@1.1.0** (MIT): Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (sindresorhus.com)
- **finalhandler@2.1.1** (MIT): Copyright (c) 2014-2022 Douglas Christopher Wilson <doug@somethingdoug.com>
- **flow-enums-runtime@0.0.6** (MIT): Copyright (c) Facebook, Inc. and its affiliates.
- **forwarded@0.2.0** (MIT): Copyright (c) 2014-2017 Douglas Christopher Wilson
- **fresh@2.0.0** (MIT): Copyright (c) 2012 TJ Holowaychuk <tj@vision-media.ca> / Copyright (c) 2016-2017 Douglas Christopher Wilson <doug@somethingdoug.com>
- **function-bind@1.1.2** (MIT): Copyright (c) 2013 Raynos.
- **get-intrinsic@1.3.0** (MIT): Copyright (c) 2020 Jordan Harband
- **get-proto@1.0.1** (MIT): Copyright (c) 2025 Jordan Harband
- **gopd@1.2.0** (MIT): Copyright (c) 2022 Jordan Harband
- **has-symbols@1.1.0** (MIT): Copyright (c) 2016 Jordan Harband
- **hasown@2.0.4** (MIT): Copyright (c) Jordan Harband and contributors
- **helmet@8.3.0** (MIT): Copyright (c) 2012-2026 Evan Hahn, Adam Baldwin
- **http-errors@2.0.1** (MIT): Copyright (c) 2014 Jonathan Ong me@jongleberry.com / Copyright (c) 2016 Douglas Christopher Wilson doug@somethingdoug.com
- **iconv-lite@0.7.3** (MIT): Copyright (c) 2011 Alexander Shtuchkin
- **ieee754@1.2.1** (BSD-3-Clause): Copyright 2008 Fair Oaks Labs, Inc.
- **inherits@2.0.4** (ISC): Copyright (c) Isaac Z. Schlueter
- **invariant@2.2.4** (MIT): Copyright (c) 2013-present, Facebook, Inc.
- **ipaddr.js@1.9.1** (MIT): Copyright (C) 2011-2017 whitequark <whitequark@whitequark.org>
- **is-arrayish@0.3.4** (MIT): Copyright (c) 2015 JD Ballard
- **is-promise@4.0.0** (MIT): Copyright (c) 2014 Forbes Lindesay
- **iterare@1.2.1** (ISC): Copyright (c) 2016, Felix Frederick Becker
- **load-esm@1.0.3** (MIT): Copyright © 2025 Borewit
- **math-intrinsics@1.1.0** (MIT): Copyright (c) 2024 ECMAScript Shims
- **media-typer@1.1.1** (MIT): Copyright (c) 2014-2017 Douglas Christopher Wilson
- **memoize-one@5.2.1** (MIT): Copyright (c) 2019 Alexander Reardon
- **merge-descriptors@2.0.0** (MIT): Copyright (c) Jonathan Ong <me@jongleberry.com> / Copyright (c) Douglas Christopher Wilson <doug@somethingdoug.com> / Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (https://sindresorhus.com)
- **mime-db@1.54.0** (MIT): Copyright (c) 2014 Jonathan Ong <me@jongleberry.com> / Copyright (c) 2015-2022 Douglas Christopher Wilson <doug@somethingdoug.com>
- **mime-types@3.0.2** (MIT): Copyright (c) 2014 Jonathan Ong <me@jongleberry.com> / Copyright (c) 2015 Douglas Christopher Wilson <doug@somethingdoug.com>
- **ms@2.1.3** (MIT): Copyright (c) 2020 Vercel, Inc.
- **multer@2.5.0** (MIT): Copyright (c) 2014 Hage Yaapa <[http://www.hacksparrow.com](http://www.hacksparrow.com)>
- **nanoid@3.3.20** (MIT): Copyright 2017 Andrey Sitnik <andrey@sitnik.ru>
- **negotiator@1.1.0** (MIT): Copyright (c) 2012-2014 Federico Romero / Copyright (c) 2012-2014 Isaac Z. Schlueter / Copyright (c) 2014-2015 Douglas Christopher Wilson
- **nullthrows@1.1.1** (MIT): Copyright (c) 2016 Andres Suarez
- **object-assign@4.1.1** (MIT): Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (sindresorhus.com)
- **object-inspect@1.13.4** (MIT): Copyright (c) 2013 James Halliday
- **on-finished@2.4.2** (MIT): Copyright (c) 2013 Jonathan Ong <me@jongleberry.com> / Copyright (c) 2014 Douglas Christopher Wilson <doug@somethingdoug.com>
- **once@1.4.0** (ISC): Copyright (c) Isaac Z. Schlueter and Contributors
- **parseurl@1.3.3** (MIT): Copyright (c) 2014 Jonathan Ong <me@jongleberry.com> / Copyright (c) 2014-2017 Douglas Christopher Wilson <doug@somethingdoug.com>
- **path-to-regexp@8.4.2** (MIT): Copyright (c) 2014 Blake Embrey (hello@blakeembrey.com)
- **pg@8.23.1** (MIT): Copyright (c) 2010 - 2021 Brian Carlson
- **pg-connection-string@2.14.1** (MIT): Copyright (c) 2014 Iced Development
- **pg-int8@1.0.1** (ISC): Copyright © 2017, Charmander <~@charmander.me>
- **pg-pool@3.14.0** (MIT): Copyright (c) 2017 Brian M. Carlson
- **pg-protocol@1.16.1** (MIT): Copyright (c) 2010 - 2021 Brian Carlson
- **pg-types@2.2.0** (MIT): pachetul nu are fișier de licență
- **pgpass@1.0.5** (MIT): pachetul nu are fișier de licență
- **pkijs@4.0.0** (BSD-3-Clause): Copyright (c) 2014, GlobalSign / Copyright (c) 2015-2019, Peculiar Ventures
- **postgres-array@2.0.0** (MIT): Copyright (c) Ben Drucker <bvdrucker@gmail.com> (bendrucker.me)
- **postgres-bytea@1.0.1** (MIT): Copyright (c) Ben Drucker <bvdrucker@gmail.com> (bendrucker.me)
- **postgres-date@1.0.7** (MIT): Copyright (c) Ben Drucker <bvdrucker@gmail.com> (bendrucker.me)
- **postgres-interval@1.2.0** (MIT): Copyright (c) Ben Drucker <bvdrucker@gmail.com> (bendrucker.me)
- **promise@8.3.0** (MIT): Copyright (c) 2014 Forbes Lindesay
- **proxy-addr@2.0.8** (MIT): Copyright (c) 2014-2016 Douglas Christopher Wilson
- **qs@6.16.1** (BSD-3-Clause): Copyright (c) 2014, Nathan LaFreniere and other [contributors](https://github.com/ljharb/qs/graphs/contributors)
- **query-string@7.1.3** (MIT): Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (http://sindresorhus.com)
- **range-parser@1.3.0** (MIT): Copyright (c) 2012-2014 TJ Holowaychuk <tj@vision-media.ca> / Copyright (c) 2015-2016 Douglas Christopher Wilson <doug@somethingdoug.com
- **raw-body@3.0.2** (MIT): Copyright (c) 2013-2014 Jonathan Ong <me@jongleberry.com> / Copyright (c) 2014-2022 Douglas Christopher Wilson <doug@somethingdoug.com>
- **react@19.2.3** (MIT): Copyright (c) Meta Platforms, Inc. and affiliates.
- **react@19.3.1** (MIT): Copyright (c) Meta Platforms, Inc. and affiliates.
- **react-dom@19.3.1** (MIT): Copyright (c) Meta Platforms, Inc. and affiliates.
- **react-freeze@1.0.4** (MIT): Copyright (c) 2021 Software Mansion
- **react-is@19.3.1** (MIT): Copyright (c) Meta Platforms, Inc. and affiliates.
- **react-native@0.86.3** (MIT): Copyright (c) Meta Platforms, Inc. and affiliates.
- **react-native-safe-area-context@5.7.0** (MIT): Copyright (c) 2019 Th3rd Wave
- **react-native-screens@4.26.2** (MIT): Copyright (c) 2018 Software Mansion <swmansion.com>
- **react-native-worklets@0.13.1** (MIT): Copyright (c) 2024 nobody
- **react-router@8.5.3** (MIT): Copyright (c) React Training LLC 2015-2019 / Copyright (c) Remix Software Inc. 2020-2021 / Copyright (c) Shopify Inc. 2022-2023
- **reflect-metadata@0.2.2** (Apache-2.0): fără notă de copyright în fișierul de licență
- **regenerator-runtime@0.13.11** (MIT): Copyright (c) 2014-present, Facebook, Inc.
- **router@2.2.0** (MIT): Copyright (c) 2013 Roman Shtylman / Copyright (c) 2014-2022 Douglas Christopher Wilson
- **rxjs@7.8.2** (Apache-2.0): (c) You must retain, in the Source form of any Derivative Works / Copyright (c) 2015-2018 Google, Inc., Netflix, Inc., Microsoft Corp. and contributors
- **safer-buffer@2.1.2** (MIT): Copyright (c) 2018 Nikita Skovoroda <chalkerx@gmail.com>
- **scheduler@0.27.0** (MIT): Copyright (c) Meta Platforms, Inc. and affiliates.
- **scheduler@0.28.0** (MIT): Copyright (c) Meta Platforms, Inc. and affiliates.
- **send@1.2.1** (MIT): Copyright (c) 2012 TJ Holowaychuk / Copyright (c) 2014-2022 Douglas Christopher Wilson
- **serve-static@2.2.1** (MIT): Copyright (c) 2010 Sencha Inc. / Copyright (c) 2011 LearnBoost / Copyright (c) 2011 TJ Holowaychuk / Copyright (c) 2014-2016 Douglas Christopher Wilson
- **setprototypeof@1.2.0** (ISC): Copyright (c) 2015, Wes Todd
- **side-channel@1.1.1** (MIT): Copyright (c) 2019 Jordan Harband
- **side-channel-list@1.0.1** (MIT): Copyright (c) 2024 Jordan Harband
- **side-channel-map@1.0.1** (MIT): Copyright (c) 2024 Jordan Harband
- **side-channel-weakmap@1.0.2** (MIT): Copyright (c) 2019 Jordan Harband
- **simple-swizzle@0.2.4** (MIT): Copyright (c) 2015 Josh Junon
- **split-on-first@1.1.0** (MIT): Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (sindresorhus.com)
- **split2@4.2.0** (ISC): Copyright (c) 2014-2018, Matteo Collina <hello@matteocollina.com>
- **stacktrace-parser@0.1.11** (MIT): Copyright (c) 2014-2019 Georg Tavonius
- **standard-navigation@0.0.5** (MIT): pachetul nu are fișier de licență
- **statuses@2.0.2** (MIT): Copyright (c) 2014 Jonathan Ong <me@jongleberry.com> / Copyright (c) 2016 Douglas Christopher Wilson <doug@somethingdoug.com>
- **streamsearch@1.1.0** (MIT): fără notă de copyright în fișierul de licență
- **strict-uri-encode@2.0.0** (MIT): Copyright (c) Kevin Martensson <kevinmartensson@gmail.com> (github.com/kevva)
- **strtok3@10.6.2** (MIT): Copyright © 2026 Borewit
- **toidentifier@1.0.1** (MIT): Copyright (c) 2016 Douglas Christopher Wilson <doug@somethingdoug.com>
- **token-types@6.1.2** (MIT): Copyright © 2026 Borewit
- **tslib@2.8.1** (0BSD): Copyright (c) Microsoft Corporation.
- **type-is@1.6.18** (MIT): Copyright (c) 2014 Jonathan Ong <me@jongleberry.com> / Copyright (c) 2014-2015 Douglas Christopher Wilson <doug@somethingdoug.com>
- **type-is@2.1.0** (MIT): Copyright (c) 2014 Jonathan Ong <me@jongleberry.com> / Copyright (c) 2014-2015 Douglas Christopher Wilson <doug@somethingdoug.com>
- **uid@2.0.2** (MIT): Copyright (c) Luke Edwards <luke.edwards05@gmail.com> (lukeed.com)
- **uint8array-extras@1.6.0** (MIT): Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (https://sindresorhus.com)
- **unpipe@1.0.0** (MIT): Copyright (c) 2015 Douglas Christopher Wilson <doug@somethingdoug.com>
- **vary@1.1.2** (MIT): Copyright (c) 2014-2017 Douglas Christopher Wilson
- **warn-once@0.1.1** (MIT): Copyright (c) 2022 Satyajit Sahoo
- **whatwg-fetch@3.6.20** (MIT): Copyright (c) 2014-2023 GitHub, Inc.
- **whatwg-url-minimum@0.1.2** (MIT): Copyright (c) Phil Pluckthun, / Copyright (c) 650 Industries, Inc. (aka Expo), / Copyright (c) Sebastian Mayr
- **wrappy@1.0.2** (ISC): Copyright (c) Isaac Z. Schlueter and Contributors
- **xtend@4.0.2** (MIT): Copyright (c) 2012-2014 Raynos.

## 5. Textele integrale ale licențelor

### Licența proiectului (MIT)

```
MIT License

Copyright (c) 2026 Bogdan-Andrei Cernea

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### GNU Lesser General Public License 2.1 (JMRTD, SCUBA)

```
GNU LESSER GENERAL PUBLIC LICENSE
                       Version 2.1, February 1999

 Copyright (C) 1991, 1999 Free Software Foundation, Inc.
 <https://fsf.org/>
 Everyone is permitted to copy and distribute verbatim copies
 of this license document, but changing it is not allowed.

[This is the first released version of the Lesser GPL.  It also counts
 as the successor of the GNU Library Public License, version 2, hence
 the version number 2.1.]

                            Preamble

  The licenses for most software are designed to take away your
freedom to share and change it.  By contrast, the GNU General Public
Licenses are intended to guarantee your freedom to share and change
free software--to make sure the software is free for all its users.

  This license, the Lesser General Public License, applies to some
specially designated software packages--typically libraries--of the
Free Software Foundation and other authors who decide to use it.  You
can use it too, but we suggest you first think carefully about whether
this license or the ordinary General Public License is the better
strategy to use in any particular case, based on the explanations below.

  When we speak of free software, we are referring to freedom of use,
not price.  Our General Public Licenses are designed to make sure that
you have the freedom to distribute copies of free software (and charge
for this service if you wish); that you receive source code or can get
it if you want it; that you can change the software and use pieces of
it in new free programs; and that you are informed that you can do
these things.

  To protect your rights, we need to make restrictions that forbid
distributors to deny you these rights or to ask you to surrender these
rights.  These restrictions translate to certain responsibilities for
you if you distribute copies of the library or if you modify it.

  For example, if you distribute copies of the library, whether gratis
or for a fee, you must give the recipients all the rights that we gave
you.  You must make sure that they, too, receive or can get the source
code.  If you link other code with the library, you must provide
complete object files to the recipients, so that they can relink them
with the library after making changes to the library and recompiling
it.  And you must show them these terms so they know their rights.

  We protect your rights with a two-step method: (1) we copyright the
library, and (2) we offer you this license, which gives you legal
permission to copy, distribute and/or modify the library.

  To protect each distributor, we want to make it very clear that
there is no warranty for the free library.  Also, if the library is
modified by someone else and passed on, the recipients should know
that what they have is not the original version, so that the original
author's reputation will not be affected by problems that might be
introduced by others.

  Finally, software patents pose a constant threat to the existence of
any free program.  We wish to make sure that a company cannot
effectively restrict the users of a free program by obtaining a
restrictive license from a patent holder.  Therefore, we insist that
any patent license obtained for a version of the library must be
consistent with the full freedom of use specified in this license.

  Most GNU software, including some libraries, is covered by the
ordinary GNU General Public License.  This license, the GNU Lesser
General Public License, applies to certain designated libraries, and
is quite different from the ordinary General Public License.  We use
this license for certain libraries in order to permit linking those
libraries into non-free programs.

  When a program is linked with a library, whether statically or using
a shared library, the combination of the two is legally speaking a
combined work, a derivative of the original library.  The ordinary
General Public License therefore permits such linking only if the
entire combination fits its criteria of freedom.  The Lesser General
Public License permits more lax criteria for linking other code with
the library.

  We call this license the "Lesser" General Public License because it
does Less to protect the user's freedom than the ordinary General
Public License.  It also provides other free software developers Less
of an advantage over competing non-free programs.  These disadvantages
are the reason we use the ordinary General Public License for many
libraries.  However, the Lesser license provides advantages in certain
special circumstances.

  For example, on rare occasions, there may be a special need to
encourage the widest possible use of a certain library, so that it becomes
a de-facto standard.  To achieve this, non-free programs must be
allowed to use the library.  A more frequent case is that a free
library does the same job as widely used non-free libraries.  In this
case, there is little to gain by limiting the free library to free
software only, so we use the Lesser General Public License.

  In other cases, permission to use a particular library in non-free
programs enables a greater number of people to use a large body of
free software.  For example, permission to use the GNU C Library in
non-free programs enables many more people to use the whole GNU
operating system, as well as its variant, the GNU/Linux operating
system.

  Although the Lesser General Public License is Less protective of the
users' freedom, it does ensure that the user of a program that is
linked with the Library has the freedom and the wherewithal to run
that program using a modified version of the Library.

  The precise terms and conditions for copying, distribution and
modification follow.  Pay close attention to the difference between a
"work based on the library" and a "work that uses the library".  The
former contains code derived from the library, whereas the latter must
be combined with the library in order to run.

                  GNU LESSER GENERAL PUBLIC LICENSE
   TERMS AND CONDITIONS FOR COPYING, DISTRIBUTION AND MODIFICATION

  0. This License Agreement applies to any software library or other
program which contains a notice placed by the copyright holder or
other authorized party saying it may be distributed under the terms of
this Lesser General Public License (also called "this License").
Each licensee is addressed as "you".

  A "library" means a collection of software functions and/or data
prepared so as to be conveniently linked with application programs
(which use some of those functions and data) to form executables.

  The "Library", below, refers to any such software library or work
which has been distributed under these terms.  A "work based on the
Library" means either the Library or any derivative work under
copyright law: that is to say, a work containing the Library or a
portion of it, either verbatim or with modifications and/or translated
straightforwardly into another language.  (Hereinafter, translation is
included without limitation in the term "modification".)

  "Source code" for a work means the preferred form of the work for
making modifications to it.  For a library, complete source code means
all the source code for all modules it contains, plus any associated
interface definition files, plus the scripts used to control compilation
and installation of the library.

  Activities other than copying, distribution and modification are not
covered by this License; they are outside its scope.  The act of
running a program using the Library is not restricted, and output from
such a program is covered only if its contents constitute a work based
on the Library (independent of the use of the Library in a tool for
writing it).  Whether that is true depends on what the Library does
and what the program that uses the Library does.

  1. You may copy and distribute verbatim copies of the Library's
complete source code as you receive it, in any medium, provided that
you conspicuously and appropriately publish on each copy an
appropriate copyright notice and disclaimer of warranty; keep intact
all the notices that refer to this License and to the absence of any
warranty; and distribute a copy of this License along with the
Library.

  You may charge a fee for the physical act of transferring a copy,
and you may at your option offer warranty protection in exchange for a
fee.

  2. You may modify your copy or copies of the Library or any portion
of it, thus forming a work based on the Library, and copy and
distribute such modifications or work under the terms of Section 1
above, provided that you also meet all of these conditions:

    a) The modified work must itself be a software library.

    b) You must cause the files modified to carry prominent notices
    stating that you changed the files and the date of any change.

    c) You must cause the whole of the work to be licensed at no
    charge to all third parties under the terms of this License.

    d) If a facility in the modified Library refers to a function or a
    table of data to be supplied by an application program that uses
    the facility, other than as an argument passed when the facility
    is invoked, then you must make a good faith effort to ensure that,
    in the event an application does not supply such function or
    table, the facility still operates, and performs whatever part of
    its purpose remains meaningful.

    (For example, a function in a library to compute square roots has
    a purpose that is entirely well-defined independent of the
    application.  Therefore, Subsection 2d requires that any
    application-supplied function or table used by this function must
    be optional: if the application does not supply it, the square
    root function must still compute square roots.)

These requirements apply to the modified work as a whole.  If
identifiable sections of that work are not derived from the Library,
and can be reasonably considered independent and separate works in
themselves, then this License, and its terms, do not apply to those
sections when you distribute them as separate works.  But when you
distribute the same sections as part of a whole which is a work based
on the Library, the distribution of the whole must be on the terms of
this License, whose permissions for other licensees extend to the
entire whole, and thus to each and every part regardless of who wrote
it.

Thus, it is not the intent of this section to claim rights or contest
your rights to work written entirely by you; rather, the intent is to
exercise the right to control the distribution of derivative or
collective works based on the Library.

In addition, mere aggregation of another work not based on the Library
with the Library (or with a work based on the Library) on a volume of
a storage or distribution medium does not bring the other work under
the scope of this License.

  3. You may opt to apply the terms of the ordinary GNU General Public
License instead of this License to a given copy of the Library.  To do
this, you must alter all the notices that refer to this License, so
that they refer to the ordinary GNU General Public License, version 2,
instead of to this License.  (If a newer version than version 2 of the
ordinary GNU General Public License has appeared, then you can specify
that version instead if you wish.)  Do not make any other change in
these notices.

  Once this change is made in a given copy, it is irreversible for
that copy, so the ordinary GNU General Public License applies to all
subsequent copies and derivative works made from that copy.

  This option is useful when you wish to copy part of the code of
the Library into a program that is not a library.

  4. You may copy and distribute the Library (or a portion or
derivative of it, under Section 2) in object code or executable form
under the terms of Sections 1 and 2 above provided that you accompany
it with the complete corresponding machine-readable source code, which
must be distributed under the terms of Sections 1 and 2 above on a
medium customarily used for software interchange.

  If distribution of object code is made by offering access to copy
from a designated place, then offering equivalent access to copy the
source code from the same place satisfies the requirement to
distribute the source code, even though third parties are not
compelled to copy the source along with the object code.

  5. A program that contains no derivative of any portion of the
Library, but is designed to work with the Library by being compiled or
linked with it, is called a "work that uses the Library".  Such a
work, in isolation, is not a derivative work of the Library, and
therefore falls outside the scope of this License.

  However, linking a "work that uses the Library" with the Library
creates an executable that is a derivative of the Library (because it
contains portions of the Library), rather than a "work that uses the
library".  The executable is therefore covered by this License.
Section 6 states terms for distribution of such executables.

  When a "work that uses the Library" uses material from a header file
that is part of the Library, the object code for the work may be a
derivative work of the Library even though the source code is not.
Whether this is true is especially significant if the work can be
linked without the Library, or if the work is itself a library.  The
threshold for this to be true is not precisely defined by law.

  If such an object file uses only numerical parameters, data
structure layouts and accessors, and small macros and small inline
functions (ten lines or less in length), then the use of the object
file is unrestricted, regardless of whether it is legally a derivative
work.  (Executables containing this object code plus portions of the
Library will still fall under Section 6.)

  Otherwise, if the work is a derivative of the Library, you may
distribute the object code for the work under the terms of Section 6.
Any executables containing that work also fall under Section 6,
whether or not they are linked directly with the Library itself.

  6. As an exception to the Sections above, you may also combine or
link a "work that uses the Library" with the Library to produce a
work containing portions of the Library, and distribute that work
under terms of your choice, provided that the terms permit
modification of the work for the customer's own use and reverse
engineering for debugging such modifications.

  You must give prominent notice with each copy of the work that the
Library is used in it and that the Library and its use are covered by
this License.  You must supply a copy of this License.  If the work
during execution displays copyright notices, you must include the
copyright notice for the Library among them, as well as a reference
directing the user to the copy of this License.  Also, you must do one
of these things:

    a) Accompany the work with the complete corresponding
    machine-readable source code for the Library including whatever
    changes were used in the work (which must be distributed under
    Sections 1 and 2 above); and, if the work is an executable linked
    with the Library, with the complete machine-readable "work that
    uses the Library", as object code and/or source code, so that the
    user can modify the Library and then relink to produce a modified
    executable containing the modified Library.  (It is understood
    that the user who changes the contents of definitions files in the
    Library will not necessarily be able to recompile the application
    to use the modified definitions.)

    b) Use a suitable shared library mechanism for linking with the
    Library.  A suitable mechanism is one that (1) uses at run time a
    copy of the library already present on the user's computer system,
    rather than copying library functions into the executable, and (2)
    will operate properly with a modified version of the library, if
    the user installs one, as long as the modified version is
    interface-compatible with the version that the work was made with.

    c) Accompany the work with a written offer, valid for at
    least three years, to give the same user the materials
    specified in Subsection 6a, above, for a charge no more
    than the cost of performing this distribution.

    d) If distribution of the work is made by offering access to copy
    from a designated place, offer equivalent access to copy the above
    specified materials from the same place.

    e) Verify that the user has already received a copy of these
    materials or that you have already sent this user a copy.

  For an executable, the required form of the "work that uses the
Library" must include any data and utility programs needed for
reproducing the executable from it.  However, as a special exception,
the materials to be distributed need not include anything that is
normally distributed (in either source or binary form) with the major
components (compiler, kernel, and so on) of the operating system on
which the executable runs, unless that component itself accompanies
the executable.

  It may happen that this requirement contradicts the license
restrictions of other proprietary libraries that do not normally
accompany the operating system.  Such a contradiction means you cannot
use both them and the Library together in an executable that you
distribute.

  7. You may place library facilities that are a work based on the
Library side-by-side in a single library together with other library
facilities not covered by this License, and distribute such a combined
library, provided that the separate distribution of the work based on
the Library and of the other library facilities is otherwise
permitted, and provided that you do these two things:

    a) Accompany the combined library with a copy of the same work
    based on the Library, uncombined with any other library
    facilities.  This must be distributed under the terms of the
    Sections above.

    b) Give prominent notice with the combined library of the fact
    that part of it is a work based on the Library, and explaining
    where to find the accompanying uncombined form of the same work.

  8. You may not copy, modify, sublicense, link with, or distribute
the Library except as expressly provided under this License.  Any
attempt otherwise to copy, modify, sublicense, link with, or
distribute the Library is void, and will automatically terminate your
rights under this License.  However, parties who have received copies,
or rights, from you under this License will not have their licenses
terminated so long as such parties remain in full compliance.

  9. You are not required to accept this License, since you have not
signed it.  However, nothing else grants you permission to modify or
distribute the Library or its derivative works.  These actions are
prohibited by law if you do not accept this License.  Therefore, by
modifying or distributing the Library (or any work based on the
Library), you indicate your acceptance of this License to do so, and
all its terms and conditions for copying, distributing or modifying
the Library or works based on it.

  10. Each time you redistribute the Library (or any work based on the
Library), the recipient automatically receives a license from the
original licensor to copy, distribute, link with or modify the Library
subject to these terms and conditions.  You may not impose any further
restrictions on the recipients' exercise of the rights granted herein.
You are not responsible for enforcing compliance by third parties with
this License.

  11. If, as a consequence of a court judgment or allegation of patent
infringement or for any other reason (not limited to patent issues),
conditions are imposed on you (whether by court order, agreement or
otherwise) that contradict the conditions of this License, they do not
excuse you from the conditions of this License.  If you cannot
distribute so as to satisfy simultaneously your obligations under this
License and any other pertinent obligations, then as a consequence you
may not distribute the Library at all.  For example, if a patent
license would not permit royalty-free redistribution of the Library by
all those who receive copies directly or indirectly through you, then
the only way you could satisfy both it and this License would be to
refrain entirely from distribution of the Library.

If any portion of this section is held invalid or unenforceable under any
particular circumstance, the balance of the section is intended to apply,
and the section as a whole is intended to apply in other circumstances.

It is not the purpose of this section to induce you to infringe any
patents or other property right claims or to contest validity of any
such claims; this section has the sole purpose of protecting the
integrity of the free software distribution system which is
implemented by public license practices.  Many people have made
generous contributions to the wide range of software distributed
through that system in reliance on consistent application of that
system; it is up to the author/donor to decide if he or she is willing
to distribute software through any other system and a licensee cannot
impose that choice.

This section is intended to make thoroughly clear what is believed to
be a consequence of the rest of this License.

  12. If the distribution and/or use of the Library is restricted in
certain countries either by patents or by copyrighted interfaces, the
original copyright holder who places the Library under this License may add
an explicit geographical distribution limitation excluding those countries,
so that distribution is permitted only in or among countries not thus
excluded.  In such case, this License incorporates the limitation as if
written in the body of this License.

  13. The Free Software Foundation may publish revised and/or new
versions of the Lesser General Public License from time to time.
Such new versions will be similar in spirit to the present version,
but may differ in detail to address new problems or concerns.

Each version is given a distinguishing version number.  If the Library
specifies a version number of this License which applies to it and
"any later version", you have the option of following the terms and
conditions either of that version or of any later version published by
the Free Software Foundation.  If the Library does not specify a
license version number, you may choose any version ever published by
the Free Software Foundation.

  14. If you wish to incorporate parts of the Library into other free
programs whose distribution conditions are incompatible with these,
write to the author to ask for permission.  For software which is
copyrighted by the Free Software Foundation, write to the Free
Software Foundation; we sometimes make exceptions for this.  Our
decision will be guided by the two goals of preserving the free status
of all derivatives of our free software and of promoting the sharing
and reuse of software generally.

                            NO WARRANTY

  15. BECAUSE THE LIBRARY IS LICENSED FREE OF CHARGE, THERE IS NO
WARRANTY FOR THE LIBRARY, TO THE EXTENT PERMITTED BY APPLICABLE LAW.
EXCEPT WHEN OTHERWISE STATED IN WRITING THE COPYRIGHT HOLDERS AND/OR
OTHER PARTIES PROVIDE THE LIBRARY "AS IS" WITHOUT WARRANTY OF ANY
KIND, EITHER EXPRESSED OR IMPLIED, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR
PURPOSE.  THE ENTIRE RISK AS TO THE QUALITY AND PERFORMANCE OF THE
LIBRARY IS WITH YOU.  SHOULD THE LIBRARY PROVE DEFECTIVE, YOU ASSUME
THE COST OF ALL NECESSARY SERVICING, REPAIR OR CORRECTION.

  16. IN NO EVENT UNLESS REQUIRED BY APPLICABLE LAW OR AGREED TO IN
WRITING WILL ANY COPYRIGHT HOLDER, OR ANY OTHER PARTY WHO MAY MODIFY
AND/OR REDISTRIBUTE THE LIBRARY AS PERMITTED ABOVE, BE LIABLE TO YOU
FOR DAMAGES, INCLUDING ANY GENERAL, SPECIAL, INCIDENTAL OR
CONSEQUENTIAL DAMAGES ARISING OUT OF THE USE OR INABILITY TO USE THE
LIBRARY (INCLUDING BUT NOT LIMITED TO LOSS OF DATA OR DATA BEING
RENDERED INACCURATE OR LOSSES SUSTAINED BY YOU OR THIRD PARTIES OR A
FAILURE OF THE LIBRARY TO OPERATE WITH ANY OTHER SOFTWARE), EVEN IF
SUCH HOLDER OR OTHER PARTY HAS BEEN ADVISED OF THE POSSIBILITY OF SUCH
DAMAGES.

                     END OF TERMS AND CONDITIONS

           How to Apply These Terms to Your New Libraries

  If you develop a new library, and you want it to be of the greatest
possible use to the public, we recommend making it free software that
everyone can redistribute and change.  You can do so by permitting
redistribution under these terms (or, alternatively, under the terms of the
ordinary General Public License).

  To apply these terms, attach the following notices to the library.  It is
safest to attach them to the start of each source file to most effectively
convey the exclusion of warranty; and each file should have at least the
"copyright" line and a pointer to where the full notice is found.

    <one line to give the library's name and a brief idea of what it does.>
    Copyright (C) <year>  <name of author>

    This library is free software; you can redistribute it and/or
    modify it under the terms of the GNU Lesser General Public
    License as published by the Free Software Foundation; either
    version 2.1 of the License, or (at your option) any later version.

    This library is distributed in the hope that it will be useful,
    but WITHOUT ANY WARRANTY; without even the implied warranty of
    MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the GNU
    Lesser General Public License for more details.

    You should have received a copy of the GNU Lesser General Public
    License along with this library; if not, see <https://www.gnu.org/licenses/>.

Also add information on how to contact you by electronic and paper mail.

You should also get your employer (if you work as a programmer) or your
school, if any, to sign a "copyright disclaimer" for the library, if
necessary.  Here is a sample; alter the names:

  Yoyodyne, Inc., hereby disclaims all copyright interest in the
  library `Frob' (a library for tweaking knobs) written by James Random Hacker.

  <signature of Moe Ghoul>, 1 April 1990
  Moe Ghoul, President of Vice

That's all there is to it!
```

### Bouncy Castle Licence

```
MIT License

Copyright (c) 2000-2026 The Legion of the Bouncy Castle Inc. (https://www.bouncycastle.org)

Permission is hereby granted, free of charge, to any person obtaining a copy of this software
and associated documentation files (the "Software"), to deal in the Software without restriction,
including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense,
and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so,
subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial
portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED,
INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR
PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE
LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER
DEALINGS IN THE SOFTWARE.
```

### SIL Open Font License 1.1 (fonturile Atkinson Hyperlegible)

```
Copyright 2020-2024 The Atkinson Hyperlegible Next Project Authors (https://github.com/googlefonts/atkinson-hyperlegible-next)
Copyright 2020-2024 The Atkinson Hyperlegible Mono Project Authors (https://github.com/googlefonts/atkinson-hyperlegible-next-mono)

This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
https://openfontlicense.org

-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded, 
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.
```

### 0BSD

Textul, așa cum apare la pachetul `tslib@2.8.1` (la celelalte pachete diferă doar nota de copyright, din secțiunea 4).

```
Copyright (c) Microsoft Corporation.

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY
AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM
LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR
OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR
PERFORMANCE OF THIS SOFTWARE.
```

### Apache-2.0

Textul, așa cum apare la pachetul `reflect-metadata@0.2.2` (la celelalte pachete diferă doar nota de copyright, din secțiunea 4).

```
Apache License

Version 2.0, January 2004

http://www.apache.org/licenses/ 

TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

1. Definitions.

"License" shall mean the terms and conditions for use, reproduction, and distribution as defined by Sections 1 through 9 of this document.

"Licensor" shall mean the copyright owner or entity authorized by the copyright owner that is granting the License.

"Legal Entity" shall mean the union of the acting entity and all other entities that control, are controlled by, or are under common control with that entity. For the purposes of this definition, "control" means (i) the power, direct or indirect, to cause the direction or management of such entity, whether by contract or otherwise, or (ii) ownership of fifty percent (50%) or more of the outstanding shares, or (iii) beneficial ownership of such entity.

"You" (or "Your") shall mean an individual or Legal Entity exercising permissions granted by this License.

"Source" form shall mean the preferred form for making modifications, including but not limited to software source code, documentation source, and configuration files.

"Object" form shall mean any form resulting from mechanical transformation or translation of a Source form, including but not limited to compiled object code, generated documentation, and conversions to other media types.

"Work" shall mean the work of authorship, whether in Source or Object form, made available under the License, as indicated by a copyright notice that is included in or attached to the work (an example is provided in the Appendix below).

"Derivative Works" shall mean any work, whether in Source or Object form, that is based on (or derived from) the Work and for which the editorial revisions, annotations, elaborations, or other modifications represent, as a whole, an original work of authorship. For the purposes of this License, Derivative Works shall not include works that remain separable from, or merely link (or bind by name) to the interfaces of, the Work and Derivative Works thereof.

"Contribution" shall mean any work of authorship, including the original version of the Work and any modifications or additions to that Work or Derivative Works thereof, that is intentionally submitted to Licensor for inclusion in the Work by the copyright owner or by an individual or Legal Entity authorized to submit on behalf of the copyright owner. For the purposes of this definition, "submitted" means any form of electronic, verbal, or written communication sent to the Licensor or its representatives, including but not limited to communication on electronic mailing lists, source code control systems, and issue tracking systems that are managed by, or on behalf of, the Licensor for the purpose of discussing and improving the Work, but excluding communication that is conspicuously marked or otherwise designated in writing by the copyright owner as "Not a Contribution."

"Contributor" shall mean Licensor and any individual or Legal Entity on behalf of whom a Contribution has been received by Licensor and subsequently incorporated within the Work.

2. Grant of Copyright License. Subject to the terms and conditions of this License, each Contributor hereby grants to You a perpetual, worldwide, non-exclusive, no-charge, royalty-free, irrevocable copyright license to reproduce, prepare Derivative Works of, publicly display, publicly perform, sublicense, and distribute the Work and such Derivative Works in Source or Object form.

3. Grant of Patent License. Subject to the terms and conditions of this License, each Contributor hereby grants to You a perpetual, worldwide, non-exclusive, no-charge, royalty-free, irrevocable (except as stated in this section) patent license to make, have made, use, offer to sell, sell, import, and otherwise transfer the Work, where such license applies only to those patent claims licensable by such Contributor that are necessarily infringed by their Contribution(s) alone or by combination of their Contribution(s) with the Work to which such Contribution(s) was submitted. If You institute patent litigation against any entity (including a cross-claim or counterclaim in a lawsuit) alleging that the Work or a Contribution incorporated within the Work constitutes direct or contributory patent infringement, then any patent licenses granted to You under this License for that Work shall terminate as of the date such litigation is filed.

4. Redistribution. You may reproduce and distribute copies of the Work or Derivative Works thereof in any medium, with or without modifications, and in Source or Object form, provided that You meet the following conditions:

You must give any other recipients of the Work or Derivative Works a copy of this License; and

You must cause any modified files to carry prominent notices stating that You changed the files; and

You must retain, in the Source form of any Derivative Works that You distribute, all copyright, patent, trademark, and attribution notices from the Source form of the Work, excluding those notices that do not pertain to any part of the Derivative Works; and

If the Work includes a "NOTICE" text file as part of its distribution, then any Derivative Works that You distribute must include a readable copy of the attribution notices contained within such NOTICE file, excluding those notices that do not pertain to any part of the Derivative Works, in at least one of the following places: within a NOTICE text file distributed as part of the Derivative Works; within the Source form or documentation, if provided along with the Derivative Works; or, within a display generated by the Derivative Works, if and wherever such third-party notices normally appear. The contents of the NOTICE file are for informational purposes only and do not modify the License. You may add Your own attribution notices within Derivative Works that You distribute, alongside or as an addendum to the NOTICE text from the Work, provided that such additional attribution notices cannot be construed as modifying the License. You may add Your own copyright statement to Your modifications and may provide additional or different license terms and conditions for use, reproduction, or distribution of Your modifications, or for any such Derivative Works as a whole, provided Your use, reproduction, and distribution of the Work otherwise complies with the conditions stated in this License.

5. Submission of Contributions. Unless You explicitly state otherwise, any Contribution intentionally submitted for inclusion in the Work by You to the Licensor shall be under the terms and conditions of this License, without any additional terms or conditions. Notwithstanding the above, nothing herein shall supersede or modify the terms of any separate license agreement you may have executed with Licensor regarding such Contributions.

6. Trademarks. This License does not grant permission to use the trade names, trademarks, service marks, or product names of the Licensor, except as required for reasonable and customary use in describing the origin of the Work and reproducing the content of the NOTICE file.

7. Disclaimer of Warranty. Unless required by applicable law or agreed to in writing, Licensor provides the Work (and each Contributor provides its Contributions) on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied, including, without limitation, any warranties or conditions of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A PARTICULAR PURPOSE. You are solely responsible for determining the appropriateness of using or redistributing the Work and assume any risks associated with Your exercise of permissions under this License.

8. Limitation of Liability. In no event and under no legal theory, whether in tort (including negligence), contract, or otherwise, unless required by applicable law (such as deliberate and grossly negligent acts) or agreed to in writing, shall any Contributor be liable to You for damages, including any direct, indirect, special, incidental, or consequential damages of any character arising as a result of this License or out of the use or inability to use the Work (including but not limited to damages for loss of goodwill, work stoppage, computer failure or malfunction, or any and all other commercial damages or losses), even if such Contributor has been advised of the possibility of such damages.

9. Accepting Warranty or Additional Liability. While redistributing the Work or Derivative Works thereof, You may choose to offer, and charge a fee for, acceptance of support, warranty, indemnity, or other liability obligations and/or rights consistent with this License. However, in accepting such obligations, You may act only on Your own behalf and on Your sole responsibility, not on behalf of any other Contributor, and only if You agree to indemnify, defend, and hold each Contributor harmless for any liability incurred by, or claims asserted against, such Contributor by reason of your accepting any such warranty or additional liability.

END OF TERMS AND CONDITIONS
```

### BSD-3-Clause

Textul, așa cum apare la pachetul `asn1js@4.0.0` (la celelalte pachete diferă doar nota de copyright, din secțiunea 4).

```
Copyright (c) 2014, GMO GlobalSign
Copyright (c) 2015-2022, Peculiar Ventures
All rights reserved.

Author 2014-2019, Yury Strozhevsky

Redistribution and use in source and binary forms, with or without modification,
are permitted provided that the following conditions are met:

* Redistributions of source code must retain the above copyright notice, this
  list of conditions and the following disclaimer.

* Redistributions in binary form must reproduce the above copyright notice, this
  list of conditions and the following disclaimer in the documentation and/or
  other materials provided with the distribution.

* Neither the name of the copyright holder nor the names of its
  contributors may be used to endorse or promote products derived from
  this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR
ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
(INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON
ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

### ISC

Textul, așa cum apare la pachetul `@ungap/structured-clone@1.4.0` (la celelalte pachete diferă doar nota de copyright, din secțiunea 4).

```
ISC License

Copyright (c) 2021, Andrea Giammarchi, @WebReflection

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY
AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM
LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE
OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR
PERFORMANCE OF THIS SOFTWARE.
```

### MIT

Textul, așa cum apare la pachetul `@borewit/text-codec@0.2.2` (la celelalte pachete diferă doar nota de copyright, din secțiunea 4).

```
The MIT License (MIT)

Copyright © 2025 Borewit

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

### MIT AND Apache-2.0

Textul, așa cum apare la pachetul `@expo-google-fonts/material-symbols@0.4.51` (la celelalte pachete diferă doar nota de copyright, din secțiunea 4).

```
MIT License

Copyright (c) 2020 Expo

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
