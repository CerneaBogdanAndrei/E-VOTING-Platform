// Fișier generat de scripts/third-party-licenses.mjs; nu se editează de mână.
// Licențele componentelor conținute de site (lista completă: THIRD_PARTY_LICENSES.md).

export interface ThirdPartyPackage {
  name: string
  version: string
  license: string
  copyright: string[]
}

export interface NativeComponent {
  name: string
  version: string
  license: string
  copyright: string
  url: string
  use: string
}

export interface Licenses {
  /** Licența proiectului (MIT). */
  project: string
  native: NativeComponent[]
  fonts: { name: string; license: string; copyright: string[]; url: string; use: string; text: string }
  /** LGPL-2.1 (JMRTD, SCUBA), doar în aplicația mobilă. */
  lgpl: string | null
  bouncyCastle: string | null
  packages: ThirdPartyPackage[]
  /** Textul integral al fiecărei licențe din listă, după identificatorul ei. */
  texts: Record<string, string>
}

export const LICENSES: Licenses = {
  "project": "MIT License\n\nCopyright (c) 2026 Bogdan-Andrei Cernea\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the \"Software\"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all\ncopies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE\nSOFTWARE.",
  "native": [],
  "fonts": {
    "name": "Atkinson Hyperlegible Next și Atkinson Hyperlegible Mono",
    "license": "OFL-1.1",
    "copyright": [
      "Copyright 2020-2024 The Atkinson Hyperlegible Next Project Authors (https://github.com/googlefonts/atkinson-hyperlegible-next)",
      "Copyright 2020-2024 The Atkinson Hyperlegible Mono Project Authors (https://github.com/googlefonts/atkinson-hyperlegible-next-mono)"
    ],
    "url": "https://github.com/googlefonts/atkinson-hyperlegible-next",
    "use": "fonturile aplicației și ale site-ului",
    "text": "Copyright 2020-2024 The Atkinson Hyperlegible Next Project Authors (https://github.com/googlefonts/atkinson-hyperlegible-next)\nCopyright 2020-2024 The Atkinson Hyperlegible Mono Project Authors (https://github.com/googlefonts/atkinson-hyperlegible-next-mono)\n\nThis Font Software is licensed under the SIL Open Font License, Version 1.1.\nThis license is copied below, and is also available with a FAQ at:\nhttps://openfontlicense.org\n\n\n-----------------------------------------------------------\nSIL OPEN FONT LICENSE Version 1.1 - 26 February 2007\n-----------------------------------------------------------\n\nPREAMBLE\nThe goals of the Open Font License (OFL) are to stimulate worldwide\ndevelopment of collaborative font projects, to support the font creation\nefforts of academic and linguistic communities, and to provide a free and\nopen framework in which fonts may be shared and improved in partnership\nwith others.\n\nThe OFL allows the licensed fonts to be used, studied, modified and\nredistributed freely as long as they are not sold by themselves. The\nfonts, including any derivative works, can be bundled, embedded, \nredistributed and/or sold with any software provided that any reserved\nnames are not used by derivative works. The fonts and derivatives,\nhowever, cannot be released under any other type of license. The\nrequirement for fonts to remain under this license does not apply\nto any document created using the fonts or their derivatives.\n\nDEFINITIONS\n\"Font Software\" refers to the set of files released by the Copyright\nHolder(s) under this license and clearly marked as such. This may\ninclude source files, build scripts and documentation.\n\n\"Reserved Font Name\" refers to any names specified as such after the\ncopyright statement(s).\n\n\"Original Version\" refers to the collection of Font Software components as\ndistributed by the Copyright Holder(s).\n\n\"Modified Version\" refers to any derivative made by adding to, deleting,\nor substituting -- in part or in whole -- any of the components of the\nOriginal Version, by changing formats or by porting the Font Software to a\nnew environment.\n\n\"Author\" refers to any designer, engineer, programmer, technical\nwriter or other person who contributed to the Font Software.\n\nPERMISSION & CONDITIONS\nPermission is hereby granted, free of charge, to any person obtaining\na copy of the Font Software, to use, study, copy, merge, embed, modify,\nredistribute, and sell modified and unmodified copies of the Font\nSoftware, subject to the following conditions:\n\n1) Neither the Font Software nor any of its individual components,\nin Original or Modified Versions, may be sold by itself.\n\n2) Original or Modified Versions of the Font Software may be bundled,\nredistributed and/or sold with any software, provided that each copy\ncontains the above copyright notice and this license. These can be\nincluded either as stand-alone text files, human-readable headers or\nin the appropriate machine-readable metadata fields within text or\nbinary files as long as those fields can be easily viewed by the user.\n\n3) No Modified Version of the Font Software may use the Reserved Font\nName(s) unless explicit written permission is granted by the corresponding\nCopyright Holder. This restriction only applies to the primary font name as\npresented to the users.\n\n4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font\nSoftware shall not be used to promote, endorse or advertise any\nModified Version, except to acknowledge the contribution(s) of the\nCopyright Holder(s) and the Author(s) or with their explicit written\npermission.\n\n5) The Font Software, modified or unmodified, in part or in whole,\nmust be distributed entirely under this license, and must not be\ndistributed under any other license. The requirement for fonts to\nremain under this license does not apply to any document created\nusing the Font Software.\n\nTERMINATION\nThis license becomes null and void if any of the above conditions are\nnot met.\n\nDISCLAIMER\nTHE FONT SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND,\nEXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF\nMERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT\nOF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE\nCOPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,\nINCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL\nDAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING\nFROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM\nOTHER DEALINGS IN THE FONT SOFTWARE."
  },
  "lgpl": null,
  "bouncyCastle": null,
  "packages": [
    {
      "name": "@noble/curves",
      "version": "2.4.0",
      "license": "MIT",
      "copyright": [
        "Copyright (c) 2022 Paul Miller (https://paulmillr.com)"
      ]
    },
    {
      "name": "@noble/hashes",
      "version": "2.4.0",
      "license": "MIT",
      "copyright": [
        "Copyright (c) 2022 Paul Miller (https://paulmillr.com)"
      ]
    },
    {
      "name": "@remix-run/route-pattern",
      "version": "0.22.1",
      "license": "MIT",
      "copyright": [
        "Copyright (c) 2025 Shopify Inc."
      ]
    },
    {
      "name": "cookie-es",
      "version": "3.1.1",
      "license": "MIT",
      "copyright": [
        "Copyright (c) 2012-2014 Roman Shtylman <shtylman@gmail.com>",
        "Copyright (c) 2015 Douglas Christopher Wilson <doug@somethingdoug.com>",
        "Copyright (c) 2015 Nathan Friedly <nathan@nfriedly.com> (http://nfriedly.com/)"
      ]
    },
    {
      "name": "react",
      "version": "19.3.1",
      "license": "MIT",
      "copyright": [
        "Copyright (c) Meta Platforms, Inc. and affiliates."
      ]
    },
    {
      "name": "react-dom",
      "version": "19.3.1",
      "license": "MIT",
      "copyright": [
        "Copyright (c) Meta Platforms, Inc. and affiliates."
      ]
    },
    {
      "name": "react-router",
      "version": "8.5.3",
      "license": "MIT",
      "copyright": [
        "Copyright (c) React Training LLC 2015-2019",
        "Copyright (c) Remix Software Inc. 2020-2021",
        "Copyright (c) Shopify Inc. 2022-2023"
      ]
    },
    {
      "name": "scheduler",
      "version": "0.28.0",
      "license": "MIT",
      "copyright": [
        "Copyright (c) Meta Platforms, Inc. and affiliates."
      ]
    }
  ],
  "texts": {
    "MIT": "The MIT License (MIT)\n\nCopyright (c) 2022 Paul Miller (https://paulmillr.com)\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the “Software”), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in\nall copies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN\nTHE SOFTWARE."
  }
}
