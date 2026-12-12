import { defineConfig } from 'vite';
import laravel from 'laravel-vite-plugin';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import JavaScriptObfuscator from 'javascript-obfuscator';

/** تشويش كود المشغّل المحمي فقط عند البناء، حتى يصعب فهمه أو تعديله من أدوات المتصفح */
const obfuscatePlayer = () => ({
    name: 'obfuscate-secure-player',
    apply: 'build',
    enforce: 'post',
    transform(code, id) {
        if (!id.includes('/resources/js/lib/secure-player/')) return null;
        const result = JavaScriptObfuscator.obfuscate(code, {
            compact: true,
            controlFlowFlattening: true,
            controlFlowFlatteningThreshold: 0.5,
            stringArray: true,
            stringArrayEncoding: ['base64'],
            stringArrayThreshold: 0.75,
            identifierNamesGenerator: 'hexadecimal',
            transformObjectKeys: false,
            sourceMap: false,
        });
        return { code: result.getObfuscatedCode(), map: null };
    },
});

export default defineConfig({
    plugins: [
        laravel({
            input: ['resources/css/app.css', 'resources/js/main.jsx'],
            refresh: true,
        }),
        react(),
        tailwindcss(),
        obfuscatePlayer(),
    ],
    server: {
        watch: {
            ignored: ['**/storage/framework/views/**'],
        },
    },
});
