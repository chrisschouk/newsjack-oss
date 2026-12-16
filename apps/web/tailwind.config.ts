import type { Config } from 'tailwindcss'
import preset from '@totalaudiopromo/ui/tailwind-preset'

const config: Config = {
  // Presets don't need `content`; Tailwind's Config type requires it, hence the cast
  presets: [preset as unknown as Config],
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    '../../packages/ui/src/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-inter)', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}

export default config
