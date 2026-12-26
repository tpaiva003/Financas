/**
 * Os limites de envio dizem a verdade: cabem no que a Vercel aceita, e não há
 * um formulário que escape à verificação antes de enviar.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import nextConfig from "../../next.config.mjs";
import { ACTIONS_BODY_LIMIT, ENVIO_MAX_BYTES, naoCabeNoEnvio } from "./limites-envio.mjs";
import {
  AREA_MAX,
  LADO_MAX,
  medidasReduzidas,
  precisaDeReduzir,
  reduzirFotografia,
} from "./reduzir-fotografia";

const MB = 1024 * 1024;

describe("o limite de envio", () => {
  it("fica abaixo do corte da Vercel (4,5 MB) com folga para o formulário", () => {
    expect(nextConfig.experimental?.serverActions?.bodySizeLimit).toBe(ACTIONS_BODY_LIMIT);
    expect(ACTIONS_BODY_LIMIT).toBeLessThan(4_500_000);
    expect(ACTIONS_BODY_LIMIT - ENVIO_MAX_BYTES).toBeGreaterThanOrEqual(100 * 1024);
  });

  it("no limite cabe, um byte acima não, e nunca diz que 4 MB passam dos 4 MB", () => {
    expect(naoCabeNoEnvio([{ size: ENVIO_MAX_BYTES }])).toBeNull();
    expect(naoCabeNoEnvio([{ size: ENVIO_MAX_BYTES + 1 }])).toBe(
      "O ficheiro tem 4,1 MB e o máximo é 4 MB.",
    );
  });

  it("conta a soma: três ficheiros que cabem um a um podem não caber juntos", () => {
    expect(naoCabeNoEnvio([{ size: MB }, { size: MB }])).toBeNull();
    expect(naoCabeNoEnvio([{ size: 2 * MB }, { size: 2 * MB }, { size: 2.2 * MB }])).toContain(
      "somam 6,2 MB",
    );
  });

  it("os campos de ficheiro passam todos pelo CampoFicheiro", () => {
    // Os dois de anexos sobem direto ao Storage, com limite próprio.
    const diretos = ["AssetAttachments.tsx", "AvaliacaoAnexos.tsx"];
    const pasta = join(process.cwd(), "src", "components");
    const comCampo = readdirSync(pasta)
      .filter((f) => f.endsWith(".tsx"))
      .filter((f) => /type="file"/.test(readFileSync(join(pasta, f), "utf8")));
    expect(comCampo.sort()).toEqual([...diretos, "CampoFicheiro.tsx"].sort());
  });
});

describe("reduzir a fotografia do recibo", () => {
  afterEach(() => vi.unstubAllGlobals());

  const ficheiro = (type: string, name: string, size: number) => ({ type, name, size });

  it("mexe nas fotografias grandes e no HEIC, e deixa o resto em paz", () => {
    expect(precisaDeReduzir(ficheiro("image/jpeg", "a.jpg", 5 * MB))).toBe(true);
    expect(precisaDeReduzir(ficheiro("image/heic", "a.heic", 0.5 * MB))).toBe(true);
    expect(precisaDeReduzir(ficheiro("", "IMG_1.HEIC", 0.5 * MB))).toBe(true);
    expect(precisaDeReduzir(ficheiro("image/jpeg", "a.jpg", 0.5 * MB))).toBe(false);
    expect(precisaDeReduzir(ficheiro("application/pdf", "a.pdf", 6 * MB))).toBe(false);
  });

  it("respeita a proporção e nunca aumenta", () => {
    expect(medidasReduzidas(800, 600)).toEqual({ largura: 800, altura: 600 });
    const r = medidasReduzidas(3024, 4032);
    expect(r.largura / r.altura).toBeCloseTo(3024 / 4032, 2);
    expect(r.largura * r.altura).toBeLessThanOrEqual(AREA_MAX * 1.001);
  });

  it("um talão comprido e estreito mantém largura para se ler", () => {
    const r = medidasReduzidas(1200, 6500);
    expect(r.largura).toBeGreaterThan(900);
    expect(Math.max(r.largura, r.altura)).toBeLessThanOrEqual(LADO_MAX);
  });

  /** Um browser de faz de conta: só o que a função usa. */
  function browser(op: { abre: boolean; saida?: number }) {
    vi.stubGlobal(
      "Image",
      class {
        src = "";
        naturalWidth = 3024;
        naturalHeight = 4032;
        async decode() {
          if (!op.abre) throw new Error("não sei abrir isto");
        }
      },
    );
    vi.stubGlobal("document", {
      createElement: () => ({
        getContext: () => ({ fillRect() {}, drawImage() {} }),
        toBlob: (ok: (b: Blob) => void, type: string) =>
          ok(new Blob([new Uint8Array(op.saida ?? 0)], { type })),
      }),
    });
  }

  it("devolve um JPEG mais pequeno, com a extensão certa", async () => {
    browser({ abre: true, saida: 900_000 });
    const r = await reduzirFotografia(
      new File([new Uint8Array(2 * MB)], "IMG_1.HEIC", { type: "image/heic" }),
    );
    expect([r.name, r.type, r.size]).toEqual(["IMG_1.jpg", "image/jpeg", 900_000]);
  });

  it("recua para o original se o browser não a souber abrir", async () => {
    browser({ abre: false });
    const original = new File([new Uint8Array(2 * MB)], "IMG_1.HEIC", { type: "image/heic" });
    expect(await reduzirFotografia(original)).toBe(original);
  });

  it("recua para o original se o resultado sair maior", async () => {
    browser({ abre: true, saida: 3 * MB });
    const original = new File([new Uint8Array(2 * MB)], "a.jpg", { type: "image/jpeg" });
    expect(await reduzirFotografia(original)).toBe(original);
  });
});
