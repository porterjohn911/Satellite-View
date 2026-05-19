/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
        sans: ['"IBM Plex Sans"', 'system-ui', 'sans-serif'],
      },
      colors: {
        ink: '#0d1117',
        steel: '#1a2230',
        slate: '#2a3441',
        rust: '#d2691e',
        amber: '#f5a623',
        chalk: '#f4f1e8',
      },
    },
  },
  plugins: [],
}
