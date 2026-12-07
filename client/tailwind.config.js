/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        elara: {
          forest: '#16352C',
          dark: '#0E241E',
          ivory: '#F7F4ED',
          cream: '#ECE6DA',
          gold: '#B89352',
          'gold-light': '#CEAE73',
          charcoal: '#202420',
          muted: '#66665E',
        },
      },
      fontFamily: {
        display: ['"Playfair Display"', 'Georgia', 'serif'],
        editorial: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        sans: ['"Inter"', 'system-ui', '-apple-system', 'sans-serif'],
        ui: ['"DM Sans"', '"Inter"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(14, 36, 30, 0.04), 0 8px 24px -12px rgba(14, 36, 30, 0.08)',
        float: '0 4px 12px rgba(14, 36, 30, 0.06), 0 20px 44px -16px rgba(14, 36, 30, 0.14)',
      },
      spacing: {
        18: '4.5rem',
        22: '5.5rem',
      },
      maxWidth: {
        editorial: '82rem',
      },
      transitionTimingFunction: {
        luxury: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    },
  },
  plugins: [],
};
