# Cuaca dan Curah Hujan Kota-Kota Indonesia
> Dashboard cuaca realtime dan curah hujan untuk 514 kabupaten/kota di Indonesia, datanya dari BMKG dan Open-Meteo.

Demo: https://cuacaindonesia.vercel.app

## Isi Dashboard
- Peta ibu kota provinsi: titik berwarna mengikuti kondisi cuaca saat ini, klik titik untuk memilih kota
- Grafik batang: perbandingan suhu 38 ibu kota provinsi
- Grafik garis: suhu dan kelembapan per 3 jam selama tiga hari ke depan
- Grafik doughnut: proporsi kondisi cuaca ibu kota provinsi
- Grafik batang curah hujan: prakiraan 3 atau 7 hari, dan riwayat per rentang tanggal yang bisa dipilih sendiri
- Fitur interaktif: mode Hari ini, Prakiraan, dan Riwayat, pencarian 514 kabupaten/kota, pilihan rentang tanggal, klik peta, tooltip di semua grafik
- Animasi: animasi masuk Chart.js dan strip prakiraan per jam yang bisa digeser

## Sumber Data
- Nama dataset: Prakiraan cuaca BMKG per desa/kelurahan dan data cuaca Open-Meteo
- URL sumber: https://api.bmkg.go.id/publik/prakiraan-cuaca?adm4=31.71.01.1001 dan https://open-meteo.com

Data diambil langsung dari API saat halaman dibuka. BMKG menyediakan prakiraan per desa, jadi tiap kabupaten/kota diwakili satu desa dan namanya ditampilkan di dashboard. Riwayat curah hujan dari reanalisis ERA5 Open-Meteo. Kalau API tidak terjangkau, dashboard menampilkan data cadangan terakhir.

## Cara Jalankan di Lokal
Buka index.html langsung di browser, atau jalankan server lokal:
python3 -m http.server 8000
lalu buka http://localhost:8000

## Teknologi
- Chart.js (visualisasi)
- HTML + CSS + JavaScript
- Vercel (deployment)

## Anggota
- Kelompok 3 (nama dan NIM anggota menyusul)
