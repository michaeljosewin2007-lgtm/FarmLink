/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#f2f8f2',
          100: '#e0efe0',
          200: '#c3dfc4',
          300: '#98c79b',
          400: '#68a86d',
          500: '#468b4c',
          600: '#336f39',
          700: '#2a5830',
          800: '#254729',
          900: '#1f3b23',
          950: '#0f2013',
        },
        earth: {
          100: '#f5f0e6',
          200: '#e9dfc7',
          300: '#d6c49a',
          400: '#bfa06a',
          500: '#a3814c',
        },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px 0 rgba(15, 32, 19, 0.06), 0 1px 6px -1px rgba(15, 32, 19, 0.08)',
      },
    },
  },
  plugins: [],
};
