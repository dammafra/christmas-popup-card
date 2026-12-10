import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import { defineConfig, type PreviewServer, type ViteDevServer } from 'vite'
import fullReload from 'vite-plugin-full-reload'

function serveUSDZ(server: ViteDevServer | PreviewServer) {
  server.middlewares.use((request, response, next) => {
    if (request.url?.split('?')[0].endsWith('.usdz')) {
      response.setHeader('Content-Type', 'model/vnd.usdz+zip')
    }
    next()
  })
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    { name: 'usdz-content-type', configureServer: serveUSDZ, configurePreviewServer: serveUSDZ },
    fullReload('./src/**'),
    react(),
    babel({ presets: [reactCompilerPreset()] }),
    tailwindcss(),
  ],
  resolve: {
    tsconfigPaths: true,
  },
  server: {
    host: true,
  },
  build: {
    emptyOutDir: true,
    sourcemap: true,
  },
})
