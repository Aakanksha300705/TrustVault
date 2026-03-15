/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ds: {
          bg: '#0a0f1e',
          secondary: '#0d1529',
          card: '#111827',
          cardHover: '#1a2234',
          accent: '#2563eb',
          accent2: '#3b82f6',
          accentLight: '#60a5fa',
          border: '#1e2d45',
          borderBright: '#2a3f5f'
        }
      }
    }
  },
  plugins: []
};
