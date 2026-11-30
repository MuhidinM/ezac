import { describe, expect, it } from "vitest";

import { ApiError } from "@/lib/api/errors";
import {
  CODE_ALPHABET,
  CODE_EXAMPLE,
  checkCharacter,
  checkCharacterError,
  codeLookupMessage,
  formatCode,
  isNewFormat,
  isOldFormat,
  looksLikeCode,
  maskCodeInput,
  normalizeCode,
  parseCode,
} from "@/lib/beneficiary/code";

/** Every 4-character random part from a fixed seed, so failures repeat. */
function sampleRandoms(count: number): string[] {
  let seed = 7;
  const next = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed % CODE_ALPHABET.length;
  };
  return Array.from({ length: count }, () =>
    Array.from({ length: 4 }, () => CODE_ALPHABET[next()]).join(""),
  );
}

describe("CODE_ALPHABET", () => {
  it("has 29 distinct characters and none of the easy-to-misread ones", () => {
    expect(CODE_ALPHABET).toHaveLength(29);
    expect(new Set(CODE_ALPHABET).size).toBe(29);
    for (const ch of "01BILOS") expect(CODE_ALPHABET).not.toContain(ch);
  });
});

describe("normalizeCode", () => {
  it("uppercases and drops spaces, dashes and dots", () => {
    expect(normalizeCode(" ezw-wlk-4k7mu ")).toBe("EZWWLK4K7MU");
    expect(normalizeCode("EZW.WLK 4K7MU")).toBe("EZWWLK4K7MU");
    expect(normalizeCode("ezw--k7mp--3qxa")).toBe("EZWK7MP3QXA");
    expect(normalizeCode(null)).toBe("");
    expect(normalizeCode(undefined)).toBe("");
  });
});

describe("checkCharacter", () => {
  it("makes the weighted sum (weights 1-5) 0 mod 29", () => {
    for (const random of sampleRandoms(200)) {
      const code = random + checkCharacter(random);
      const sum = [...code].reduce((acc, ch, i) => acc + (i + 1) * CODE_ALPHABET.indexOf(ch), 0);
      expect(sum % 29).toBe(0);
    }
  });

  it("gives U for 4K7M, as in the backend's worked example (sum 117, 117 + 5·23 = 232 = 8·29)", () => {
    expect(checkCharacter("4K7M")).toBe("U");
    expect(parseCode(CODE_EXAMPLE)).toMatchObject({ kind: "new", checkValid: true });
  });

  it("passes the backend's valid codes and fails its invalid one (answers 4.1)", () => {
    for (const code of ["EZW-WLK-4K7MU", "EZW-WLK-AAAAG", "EZW-WLK-K7MCN"]) {
      expect(parseCode(code)).toMatchObject({ kind: "new", branch: "WLK", checkValid: true });
      expect(checkCharacterError(code)).toBeNull();
    }
    expect(checkCharacter("AAAA")).toBe("G");
    expect(checkCharacter("K7MC")).toBe("N");
    expect(parseCode("EZW-WLK-4K7MC")).toMatchObject({ kind: "new", checkValid: false });
    expect(checkCharacterError("EZW-WLK-4K7MC")).not.toBeNull();
  });

  it("ignores the branch letters", () => {
    expect(parseCode("EZW-AD-4K7MU")).toMatchObject({ checkValid: true });
    expect(parseCode("EZW-ADAM-4K7MU")).toMatchObject({ checkValid: true });
  });

  it("is case-insensitive and refuses characters outside the alphabet or the wrong length", () => {
    expect(checkCharacter("4k7m")).toBe("U");
    expect(checkCharacter("4K7O")).toBeNull();
    expect(checkCharacter("4K7")).toBeNull();
    expect(checkCharacter("4K7MM")).toBeNull();
  });

  it("catches every single wrong character", () => {
    for (const random of sampleRandoms(60)) {
      const code = random + checkCharacter(random);
      for (let pos = 0; pos < 5; pos += 1) {
        for (const ch of CODE_ALPHABET) {
          if (ch === code[pos]) continue;
          const typo = code.slice(0, pos) + ch + code.slice(pos + 1);
          expect(parseCode(`EZW-WLK-${typo}`)).toMatchObject({ checkValid: false });
        }
      }
    }
  });

  it("catches every swap of neighbouring characters, the check character included", () => {
    for (const random of sampleRandoms(300)) {
      const code = random + checkCharacter(random);
      for (let pos = 0; pos < 4; pos += 1) {
        if (code[pos] === code[pos + 1]) continue;
        const swapped = code.slice(0, pos) + code[pos + 1] + code[pos] + code.slice(pos + 2);
        expect(parseCode(`EZW-WLK-${swapped}`)).toMatchObject({ checkValid: false });
      }
    }
  });
});

describe("parseCode", () => {
  it("reads new codes with 2, 3 and 4 letter branches, grouped or not", () => {
    const tail = `4K7M${checkCharacter("4K7M")}`;
    expect(parseCode(`EZW-AD-${tail}`)).toMatchObject({ kind: "new", branch: "AD", display: `EZW-AD-${tail}` });
    expect(parseCode(`ezw wlk ${tail.toLowerCase()}`)).toMatchObject({ kind: "new", branch: "WLK" });
    expect(parseCode(`EZW.ADAM.${tail}`)).toMatchObject({ kind: "new", branch: "ADAM" });
    expect(parseCode(`EZWAD${tail}`)).toMatchObject({ kind: "new", branch: "AD", display: `EZW-AD-${tail}` });
    expect(parseCode(`EZWADAM${tail}`)).toMatchObject({ kind: "new", branch: "ADAM", display: `EZW-ADAM-${tail}` });
    expect(parseCode(`EZWWLK${tail}`)).toMatchObject({ kind: "new", branch: "WLK", display: `EZW-WLK-${tail}` });
  });

  it("reads old codes", () => {
    expect(parseCode("EZW-K7MP-3QXA")).toEqual({ kind: "old", display: "EZW-K7MP-3QXA" });
    expect(parseCode("ezw qsku kkpg")).toEqual({ kind: "old", display: "EZW-QSKU-KKPG" });
    expect(parseCode("EZWK7MP3QXA")).toEqual({ kind: "old", display: "EZW-K7MP-3QXA" });
  });

  it("lets the typed groups decide between an old code and a 3-letter branch", () => {
    const tail = `4K7M${checkCharacter("4K7M")}`;
    // Same 11 characters; only the dashes differ.
    expect(parseCode(`EZW-WLK4-${tail.slice(1)}`)).toMatchObject({ kind: "old" });
    expect(parseCode(`EZW-WLK-${tail}`)).toMatchObject({ kind: "new" });
  });

  it("reads an ungrouped 11-character code as old when the check character doesn't fit", () => {
    expect(parseCode("EZWWLK4K7MC")).toEqual({ kind: "old", display: "EZW-WLK4-K7MC" });
  });

  it("refuses anything else", () => {
    for (const input of ["", "EZW", "EZW-WLK", "EZW-W-4K7MU", "EZW-WLKAB-4K7MU", "EZW-WL1-4K7MU", "EZW-WLK-4K7M", "EZW-WLK-4K7MUU", "EZW-WLK-0K7MU", "AB-K7MP-3QXA", "Abebe", "0911223344"]) {
      expect(parseCode(input)).toBeNull();
    }
  });
});

describe("format checks", () => {
  it("tells old from new and either from neither", () => {
    expect(isNewFormat("EZW-WLK-4K7MU")).toBe(true);
    expect(isNewFormat("EZW-WLK-4K7MC")).toBe(true);
    expect(isOldFormat("EZW-WLK-4K7MU")).toBe(false);
    expect(isOldFormat("EZW-K7MP-3QXA")).toBe(true);
    expect(isNewFormat("EZW-K7MP-3QXA")).toBe(false);
    expect(looksLikeCode("ezwk7mp3qxa")).toBe(true);
    expect(looksLikeCode("Abebe Kebede")).toBe(false);
  });

  it("formats for display and leaves other text readable", () => {
    expect(formatCode("ezw wlk 4k7mu")).toBe("EZW-WLK-4K7MU");
    expect(formatCode("ezwk7mp3qxa")).toBe("EZW-K7MP-3QXA");
    expect(formatCode(" something else ")).toBe("SOMETHING ELSE");
    expect(formatCode(null)).toBe("");
  });

  it("refuses only a new code whose check character doesn't fit", () => {
    expect(checkCharacterError("EZW-WLK-4K7MC")).toMatch(/EZW-WLK-4K7MC isn't a valid code.*last character/);
    expect(checkCharacterError("ezw wlk 4k7mc")).toMatch(/last character/);
    expect(checkCharacterError("EZW-WLK-4K7MU")).toBeNull();
    // Old codes have no check character.
    expect(checkCharacterError("EZW-K7MP-3QXA")).toBeNull();
    // Unfinished codes are left to the format check.
    expect(checkCharacterError("EZW-WLK-4K7M")).toBeNull();
    expect(checkCharacterError("EZW-WL")).toBeNull();
    expect(checkCharacterError("")).toBeNull();
  });
});

describe("maskCodeInput", () => {
  it("shapes a code as it is typed", () => {
    expect(maskCodeInput("")).toBe("");
    expect(maskCodeInput("e")).toBe("E");
    expect(maskCodeInput("ez")).toBe("EZ");
    expect(maskCodeInput("ezw")).toBe("EZW");
    expect(maskCodeInput("ezw-")).toBe("EZW-");
    expect(maskCodeInput("ezwk")).toBe("EZW-K");
    expect(maskCodeInput("EZW-WLK")).toBe("EZW-WLK");
    expect(maskCodeInput("EZW-WLK-")).toBe("EZW-WLK-");
    expect(maskCodeInput("EZW-K7MP3")).toBe("EZW-K7MP-3");
    expect(maskCodeInput("EZW-WLK-4K7MUX")).toBe("EZW-WLK-4K7MU");
  });

  it("adds the prefix when the code is typed without it", () => {
    expect(maskCodeInput("wlk")).toBe("EZW-WLK");
    expect(maskCodeInput("ea")).toBe("EZW-EA");
    expect(maskCodeInput("k7mp3qxa")).toBe("EZW-K7MP-3QXA");
  });

  it("turns spaces and dots into dashes and drops other characters", () => {
    expect(maskCodeInput("ezw wlk 4k7mu")).toBe("EZW-WLK-4K7MU");
    expect(maskCodeInput("ezw.k7mp.3qxa")).toBe("EZW-K7MP-3QXA");
    expect(maskCodeInput("EZW--K7MP__3QXA")).toBe("EZW-K7MP-3QXA");
    expect(maskCodeInput("ezwk7mp3qxa")).toBe("EZW-K7MP-3QXA");
  });

  it("keeps a masked code readable by parseCode", () => {
    expect(parseCode(maskCodeInput("ezw wlk 4k7mu"))).toMatchObject({ kind: "new", checkValid: true });
    expect(parseCode(maskCodeInput("ezwk7mp3qxa"))).toMatchObject({ kind: "old" });
  });
});

describe("codeLookupMessage", () => {
  it("names the code when no household has it or its check character is wrong", () => {
    expect(codeLookupMessage(new ApiError("Not found", 404, [], null, "NOT_FOUND"), "ezwwlk4k7mu")).toBe(
      "No household has the code EZW-WLK-4K7MU.",
    );
    expect(codeLookupMessage(new ApiError("Bad", 400, [], null, "BIN_CHECK_FAILED"), "ezw-wlk-4k7mc")).toMatch(
      /^EZW-WLK-4K7MC isn't a valid code/,
    );
  });

  it("passes any other error through", () => {
    expect(codeLookupMessage(new ApiError("Access denied", 403, [], null, "OUTSIDE_SCOPE"), "EZW-WLK-4K7MU")).toBe(
      "Access denied",
    );
    expect(codeLookupMessage(new TypeError("x"), "EZW-WLK-4K7MU")).toBe("Couldn't look up the household code.");
  });
});
