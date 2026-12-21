import { defineConfig, type Connect, type Plugin } from 'vite'
import react from '@vitejs/plugin-react-swc'
import { resolve } from 'path'
import { themeStorageKey } from './src/themePreference'

const redirectPageDirectories: Connect.NextHandleFunction = (request, response, next) => {
  const path = request.url
  const canonicalPath = path?.replace(/^\/(coursework|play|animations|integrals)(?=\?|$)/, '$&/')
  if (!canonicalPath || canonicalPath === path) return next()

  response.writeHead(308, { Location: canonicalPath })
  response.end()
}

const directoryRoutes: Plugin = {
  name: 'directory-routes',
  configureServer(server) {
    server.middlewares.use(redirectPageDirectories)
  },
  configurePreviewServer(server) {
    server.middlewares.use(redirectPageDirectories)
  },
}

const restoreTheme: Plugin = {
  name: 'restore-theme',
  transformIndexHtml() {
    return [{
      tag: 'script',
      injectTo: 'head-prepend',
      children: `try { if (localStorage.getItem(${JSON.stringify(themeStorageKey)}) === 'dusk') document.documentElement.dataset.theme = 'dusk' } catch {}`,
    }]
  },
}

export default defineConfig({
  plugins: [directoryRoutes, restoreTheme, react()],
  base: '/',
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        coursework: resolve(__dirname, 'coursework/index.html'),
        animations: resolve(__dirname, 'animations/index.html'),
        integrals: resolve(__dirname, 'integrals/index.html'),
        play: resolve(__dirname, 'play/index.html'),
      },
    },
  },
  resolve: { dedupe: ['react', 'react-dom'] },
})
