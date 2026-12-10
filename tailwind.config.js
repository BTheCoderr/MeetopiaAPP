/** @type {import('tailwindcss').Config} */
const tokens = require('./design/tokens.json')

module.exports = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        // Legacy semantic surface aliases now resolve to the shared dark palette.
        ink: tokens.color.nightText,
        'ink-soft': tokens.color.nightTextSoft,
        paper: tokens.color.night,
        'paper-raised': tokens.color.nightRaised,
        line: tokens.color.nightLine,
        brand: tokens.color.violet,
        'brand-deep': tokens.color.violetDeep,
        signal: tokens.color.nightSignal,
        night: tokens.color.night,
        'night-raised': tokens.color.nightRaised,
        mist: tokens.color.nightMuted,
        danger: tokens.color.danger,
        success: tokens.color.nightSuccess,
        'danger-text': tokens.color.nightDanger,
      },
      fontFamily: {
        display: ['var(--font-display)', 'Georgia', 'serif'],
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        sm: `${tokens.radius.sm}px`,
        md: `${tokens.radius.md}px`,
        lg: `${tokens.radius.lg}px`,
      },
    },
  },
  plugins: [],
}
