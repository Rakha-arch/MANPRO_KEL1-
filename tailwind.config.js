/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,html}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif']
      },
      colors: {
        ink: '#0B0F0E',
        cream: '#F6F5F1',
        neon: '#C8F31D'
      }
    }
  },
  plugins: []
};
