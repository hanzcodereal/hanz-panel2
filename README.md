# Hanz Panel

Panel untuk menjalankan server Node.js dan Python. Developer: Hanz Dev Official.

## Login

- `/login`: masuk dengan username dan password server. Hanya server itu yang bisa dibuka.
- `/admin`: halaman tersembunyi untuk admin membuat dan mengelola server.

Akun admin diambil dari `ADMIN_USERNAME` dan `ADMIN_PASSWORD` di `.env`. Jika kosong, akun dibuat otomatis dan ditulis ke `data/admin-login.txt`.

## Menjalankan

```
npm install
npm run build
npm start
```
