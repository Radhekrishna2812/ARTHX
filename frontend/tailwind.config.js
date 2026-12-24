/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'Manrope', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['Manrope', 'Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        arthx: {
          navy: '#101827',
          secondary: '#172338',
          bg: '#0B1220',
          card: '#151F30',
          accent: '#16C784',
          negative: '#EA3943',
          text: '#F5F7FA',
          muted: '#94A3B8',
        },
      },
      boxShadow: {
        glass: '0 8px 32px rgba(0, 0, 0, 0.28)',
        glow: '0 0 0 1px rgba(22, 199, 132, 0.18), 0 12px 30px rgba(22, 199, 132, 0.08)',
      },
      animation: {
        ticker: 'ticker 38s linear infinite',
        'fade-in': 'fadeIn 0.35s ease-out both',
        'slide-up': 'slideUp 0.45s cubic-bezier(0.16, 1, 0.3, 1) both',
        pulseSlow: 'pulse 3s ease-in-out infinite',
      },
      keyframes: {
        ticker: {
          '0%': { transform: 'translateX(0%)' },
          '100%': { transform: 'translateX(-50%)' },
        },
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(14px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
    },
  },
  plugins: [],
};
