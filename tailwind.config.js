import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    path.join(__dirname, 'frontend', 'index.html'),
    path.join(__dirname, 'frontend', 'src/**/*.{js,ts,jsx,tsx}'),
  ],
  theme: {
    extend: {
      colors: {
        base: '#F7F8FA',
        ink: '#14181F',
        primary: {
          DEFAULT: '#2451B8',
          light: '#E8EEFB',
          dark: '#1A3A8A',
          50: '#EEF2FB',
          100: '#D4DEF5',
          200: '#A9BCEB',
          300: '#7E9BE0',
          400: '#5379D6',
          500: '#2451B8',
          600: '#1D4193',
          700: '#16316E',
          800: '#0E204A',
          900: '#071025',
        },
        success: {
          DEFAULT: '#1E8E5A',
          light: '#E6F5EE',
          dark: '#166B43',
        },
        warning: {
          DEFAULT: '#B8722B',
          light: '#FDF3E8',
          dark: '#8E5821',
        },
        alert: {
          DEFAULT: '#B23B3B',
          light: '#FBEAEA',
          dark: '#8A2E2E',
        },
        surface: {
          DEFAULT: '#FFFFFF',
          secondary: '#F1F3F5',
          tertiary: '#E9ECEF',
        },
        border: {
          DEFAULT: '#DEE2E6',
          light: '#F1F3F5',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['IBM Plex Mono', 'Consolas', 'monospace'],
      },
      borderRadius: {
        sm: '6px',
        md: '8px',
        lg: '12px',
        xl: '16px',
      },
      boxShadow: {
        card: '0 1px 3px rgba(0,0,0,0.06), 0 1px 2px rgba(0,0,0,0.04)',
        'card-hover': '0 4px 12px rgba(0,0,0,0.08), 0 2px 4px rgba(0,0,0,0.04)',
        dropdown: '0 10px 40px rgba(0,0,0,0.1), 0 2px 8px rgba(0,0,0,0.05)',
        modal: '0 20px 60px rgba(0,0,0,0.15), 0 4px 16px rgba(0,0,0,0.05)',
      },
      animation: {
        'fade-in': 'fadeIn 0.3s ease-out',
        'slide-in': 'slideIn 0.3s ease-out',
        'slide-up': 'slideUp 0.4s ease-out',
        'scale-in': 'scaleIn 0.2s ease-out',
        'pulse-soft': 'pulseSoft 2s ease-in-out infinite',
        'gauge-fill': 'gaugeFill 1.5s ease-out forwards',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideIn: {
          '0%': { opacity: '0', transform: 'translateX(-10px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(20px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        scaleIn: {
          '0%': { opacity: '0', transform: 'scale(0.95)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        pulseSoft: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.7' },
        },
        gaugeFill: {
          '0%': { strokeDashoffset: '283' },
        },
      },
    },
  },
  plugins: [],
};
