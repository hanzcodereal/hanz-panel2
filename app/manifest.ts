import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Hanz Panel',
    short_name: 'Hanz Panel',
    description: 'Panel untuk menjalankan dan memantau server Node.js dan Python.',
    start_url: '/',
    display: 'standalone',
    background_color: '#11111c',
    theme_color: '#11111c',
    lang: 'id',
    icons: [{ src: '/pterodactyl-logo.png', sizes: '512x512', type: 'image/png' }],
  };
}
