import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
    plugins: [
        react(),
        // src/sw.js gets the build's precache manifest; registered from src/main.jsx.
        VitePWA({
            strategies: 'injectManifest',
            srcDir: 'src',
            filename: 'sw.js',
            injectRegister: false,
            manifest: false,
            injectManifest: {
                globPatterns: ['**/*.{js,css,html,svg,png,jpg,woff2,webmanifest}'],
                // Rare font subsets still load on demand (unicode-range), just not offline.
                globIgnores: ['assets/*-{cyrillic,cyrillic-ext,greek-ext,vietnamese}-*.woff2'],
            },
        }),
    ],
    server: {
        host: true,
        port: 5176,
        allowedHosts: ['scoreboard.lvh.me', 'localhost', '127.0.0.1'],
    },
});
