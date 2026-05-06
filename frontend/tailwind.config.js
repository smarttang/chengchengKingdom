/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        space: {
          dark: '#0f172a',
          blue: '#1e3a5f',
          purple: '#2d1b4e',
          glow: '#38bdf8',
          orange: '#f97316',
          green: '#22c55e',
        },
      },
      fontFamily: {
        game: ['"ZCOOL KuaiLe"', 'Fredoka One', 'cursive'],
      },
      animation: {
        bounce: 'bounce 0.5s ease',
        pulse: 'pulse 1.5s ease-in-out infinite',
      },
    },
  },
  plugins: [],
}
