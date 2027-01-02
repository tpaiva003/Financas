import type { Config } from "tailwindcss";
import plugin from "tailwindcss/plugin";

/**
 * Um tamanho em `rem` com um tecto em `vw`.
 *
 * Com a letra do sistema a 200%, tudo o que se mede em `rem` dobra, e o que
 * dobra pior é o ar: 20 px de margem da página mais 24 de cartão, de cada lado,
 * passavam a 176 dos 390 px de um telemóvel, e era o texto que ficava sem
 * sítio. O tecto é a fatia que a medida já ocupava num ecrã de `largura` px com
 * a letra normal, por isso **a 16 px não muda nada** dessa largura para cima.
 */
const comTecto = (px: number, largura = 320) =>
  `min(${px / 16}rem, ${+((px / largura) * 100).toFixed(4)}vw)`;

const config: Config = {
  content: ["./src/**/*.{ts,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        // As cores vivem em variáveis CSS (ver globals.css) para haver tema de
        // noite e de dia. O `<alpha-value>` mantém os modificadores de opacidade
        // do Tailwind a funcionar (ex.: bg-panel/80, border-fg/30).
        bg: "rgb(var(--c-bg) / <alpha-value>)",
        panel: "rgb(var(--c-panel) / <alpha-value>)",
        panel2: "rgb(var(--c-panel2) / <alpha-value>)",
        // Linhas de separação: já trazem alfa próprio, não levam modificador.
        hair: "var(--c-hair)",
        hair2: "var(--c-hair2)",
        fg: "rgb(var(--c-fg) / <alpha-value>)",
        "fg-muted": "rgb(var(--c-fg-muted) / <alpha-value>)",
        "fg-faint": "rgb(var(--c-fg-faint) / <alpha-value>)",
        credit: "rgb(var(--c-credit) / <alpha-value>)",
        debt: "rgb(var(--c-debt) / <alpha-value>)",
        // Azul dos azulejos do Porto, a cor da marca. `marca` é o azul de
        // fundo (botões); `marca-tinta` é o tom que se lê como texto, e muda
        // conforme o tema. Ver o comentário no globals.css.
        marca: "rgb(var(--c-marca) / <alpha-value>)",
        "marca-tinta": "rgb(var(--c-marca-tinta) / <alpha-value>)",
        warn: "rgb(var(--c-warn) / <alpha-value>)",
        accent: "rgb(var(--c-fg) / <alpha-value>)",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "var(--font-sans)", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      borderRadius: {
        xl: "0.875rem",
        "2xl": "1.25rem",
        "3xl": "1.75rem",
        /**
         * O raio de uma coisa que vive DENTRO de um cartão: 10 px.
         *
         * Dois cantos arredondados, um dentro do outro, só assentam se
         * partilharem o centro — `raio de dentro = raio de fora − folga`. Com
         * folga a mais, a regra trava em metade do raio de fora, que é o que
         * este valor é: metade dos 20 px do `.card`.
         *
         * A app tinha só 8, 14 e 20, e usava o 14 para tudo o que fosse por
         * dentro: com 16 a 24 px de respiro, o que estava dentro ficava
         * SEMPRE mais redondo do que o que o continha. Vê-se como uma
         * distância que aperta e alarga ao longo da curva, e lê-se como
         * desalinhado sem se saber porquê.
         *
         * A escada é esta, cada degrau a meio do anterior:
         *   .card      20   uma superfície sobre o fundo da página
         *   inner      10   o que vive dentro de um cartão (campos, mosaicos)
         *   rounded-md  6   o que vive dentro de um painel que já está dentro
         */
        inner: "0.625rem",
      },
      /** O respiro cresce com a letra até onde o ecrã deixa. Ver `comTecto`. */
      padding: Object.fromEntries([3, 3.5, 4, 5, 6, 7, 8, 9, 10].map((n) => [n, comTecto(n * 4)])),
      /**
       * Os títulos e os números grandes também têm tecto: "Independência" ou
       * "53 922,76 €" não se podem partir ao meio, e a 200% não cabiam numa
       * linha. Continuam a crescer, só que menos do que o texto corrido, que é
       * o que precisa. O 5xl e o 6xl são só números (e o título da landing).
       */
      fontSize: {
        "3xl": [comTecto(30), { lineHeight: "1.2" }],
        "4xl": [comTecto(36), { lineHeight: "1.1111" }],
        "5xl": [comTecto(48, 360), { lineHeight: "1" }],
        "6xl": [comTecto(60, 360), { lineHeight: "1" }],
      },
      letterSpacing: {
        tightest: "-0.04em",
      },
      boxShadow: {
        soft: "0 1px 0 0 rgba(255,255,255,0.04) inset, 0 20px 50px -30px rgba(0,0,0,0.8)",
        glow: "0 0 0 1px rgba(255,255,255,0.06), 0 30px 80px -40px rgba(0,0,0,0.9)",
      },
      keyframes: {
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(12px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "fade-in": {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
      },
      animation: {
        "fade-up": "fade-up 0.6s cubic-bezier(0.16,1,0.3,1) both",
        "fade-in": "fade-in 0.8s ease both",
      },
    },
  },
  plugins: [
    /**
     * `apertado:` — quando cabe pouco texto por linha, seja pelo ecrã estreito
     * seja pela letra aumentada.
     *
     * Os pontos de corte do Tailwind medem píxeis, e um telemóvel com a letra a
     * 200% continua a ter 390. Aqui mede-se a largura **em letras**: o `rem` de
     * uma container query é o da raiz já aumentada. A 16 px são 278 px de
     * conteúdo, menos do que o telemóvel mais estreito que se usa, e por isso
     * nada disto se vê com a letra normal.
     */
    plugin(({ addVariant }) => {
      addVariant("apertado", "@container pagina (max-width: 17.4rem)");
    }),
  ],
};

export default config;
