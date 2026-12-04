import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'

// Genera todos los iconos de la PWA a partir de public/icon.svg:
//   npm run iconos
export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    transparent: { ...minimal2023Preset.transparent, padding: 0 },
    maskable: { ...minimal2023Preset.maskable, resizeOptions: { background: '#0b0d10' } },
    apple: { ...minimal2023Preset.apple, resizeOptions: { background: '#0b0d10' } },
  },
  images: ['public/icon.svg'],
})
