import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
    plugins: [react()],
    css: {
        modules: {
            // Short production class names keep the pre-rendered HTML lean.
            generateScopedName: command === 'build' ? '_[hash:base64:6]' : undefined,
        },
    },
    server: {
        host: true,
        allowedHosts: ['admin.lvh.me', 'guest.lvh.me', 'user.lvh.me', 'lvh.me'],
    },
}));
