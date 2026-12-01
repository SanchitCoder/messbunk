/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: { DEFAULT: '#FC8019', dark: '#C95F00', soft: '#FFF0E0' },
        ink: { DEFAULT: '#1C1410', 2: '#4A3F38', 3: '#7C6F66' },
        cream: { DEFAULT: '#FFF6EE', 2: '#FFEBDA' },
      },
      fontFamily: {
        display: ['"Bricolage Grotesque"', 'system-ui', 'sans-serif'],
        sans: ['"DM Sans"', 'system-ui', 'sans-serif'],
      },
      borderRadius: { xl: '8px', '2xl': '10px', '3xl': '12px' },
      boxShadow: {
        card: '0 0 0 1px rgba(28,20,16,.09), 0 1px 2px rgba(28,20,16,.04)',
        phone: '0 24px 48px -24px rgba(28,20,16,.35), 0 0 0 1px rgba(28,20,16,.9)',
      },
      keyframes: {
        shimmer: { '100%': { transform: 'translateX(100%)' } },
      },
    },
  },
  plugins: [],
};
