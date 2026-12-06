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
        ink: tokens.color.ink,
        'ink-soft': tokens.color.inkSoft,
        paper: tokens.color.paper,
        'paper-raised': tokens.color.paperRaised,
        line: tokens.color.line,
        brand: tokens.color.violet,
        'brand-deep': tokens.color.violetDeep,
        signal: tokens.color.blue,
        night: tokens.color.night,
        'night-raised': tokens.color.nightRaised,
        mist: tokens.color.mist,
        danger: tokens.color.danger,
        success: tokens.color.success,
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
