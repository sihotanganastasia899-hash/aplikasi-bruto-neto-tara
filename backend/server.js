
const express = require('express')
const cors = require('cors')
require('dotenv').config()

const app = express()
const PORT = process.env.PORT || 3001
const BATAS_SESI = 30 * 60 * 1000

const originDiizinkan = process.env.FRONTEND_ORIGIN
  ? process.env.FRONTEND_ORIGIN.split(',').map(origin => origin.trim())
  : ['http://localhost:5173', 'http://localhost:5174']

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || originDiizinkan.includes(origin)) {
      return callback(null, true)
    }

    callback(new Error('Asal permintaan tidak diizinkan.'))
  }
}))

app.use(express.json({ limit: '10kb' }))

app.get('/', (req, res) => {
  res.send('Backend Asisten Belajar Bruto, Neto, dan Tara aktif!')
})

// Mengambil angka berdasarkan nama besaran.
function ambilAngka(teks, nama) {
  const pola = new RegExp(
    '\\b' + nama + '\\s*(?:=|:)?\\s*(\\d+(?:[.,]\\d+)?)',
    'i'
  )

  const hasil = teks.match(pola)

  return hasil
    ? Number(hasil[1].replace(',', '.'))
    : null
}

// Menentukan besaran yang ditanyakan berdasarkan angka yang tersedia.
function tentukanJenis(teks) {
  const bruto = ambilAngka(teks, 'bruto')
  const neto = ambilAngka(teks, 'neto')
  const tara = ambilAngka(teks, 'tara')

  if (bruto !== null && neto !== null && tara === null) {
    return 'tara'
  }

  if (bruto !== null && tara !== null && neto === null) {
    return 'neto'
  }

  if (neto !== null && tara !== null && bruto === null) {
    return 'bruto'
  }

  return null
}

function namaBesaran(jenis) {
  return jenis.charAt(0).toUpperCase() + jenis.slice(1)
}

function rumusUntuk(jenis) {
  if (jenis === 'tara') return 'Tara = Bruto - Neto'
  if (jenis === 'neto') return 'Neto = Bruto - Tara'
  return 'Bruto = Neto + Tara'
}

function operasiUntuk(jenis, data) {
  if (jenis === 'tara') return `${data.bruto} - ${data.neto}`
  if (jenis === 'neto') return `${data.bruto} - ${data.tara}`
  return `${data.neto} + ${data.tara}`
}

function hitung(jenis, data) {
  if (jenis === 'tara') return data.bruto - data.neto
  if (jenis === 'neto') return data.bruto - data.tara
  return data.neto + data.tara
}

function periksaRumus(jenis, jawaban) {
  const teks = jawaban
    .toLowerCase()
    .replace(/\s/g, '')
    .replace(/−/g, '-')

  const pilihan = {
    tara: [
      'tara=bruto-neto',
      'bruto-neto=tara'
    ],
    neto: [
      'neto=bruto-tara',
      'bruto-tara=neto'
    ],
    bruto: [
      'bruto=neto+tara',
      'neto+tara=bruto'
    ]
  }

  return pilihan[jenis].some(rumus => teks.includes(rumus))
}

function ambilJawabanAngka(teks) {
  const cocok = teks.match(/-?\d+(?:[.,]\d+)?/)
  return cocok ? Number(cocok[0].replace(',', '.')) : NaN
}

// Penyimpanan sesi sementara dengan batas waktu.
const sesiChat = new Map()

function bersihkanSesi() {
  const sekarang = Date.now()

  for (const [id, sesi] of sesiChat.entries()) {
    if (sekarang > sesi.kedaluwarsa) {
      sesiChat.delete(id)
    }
  }
}

function simpanSesi(id, sesi) {
  sesi.kedaluwarsa = Date.now() + BATAS_SESI
  sesiChat.set(id, sesi)
}

app.post('/api/chat', async (req, res) => {
  try {
    bersihkanSesi()

    const { message, sessionId } = req.body

    if (typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({
        error: 'Pesan tidak boleh kosong.'
      })
    }

    if (
      typeof sessionId !== 'string' ||
      sessionId.length < 5 ||
      sessionId.length > 150
    ) {
      return res.status(400).json({
        error: 'ID percakapan tidak valid. Silakan refresh aplikasi.'
      })
    }

    const teks = message.trim()
    let sesi = sesiChat.get(sessionId)

    // TAHAP 1: Membaca soal cerita.
    if (!sesi || sesi.tahap === 'selesai') {
      const jenis = tentukanJenis(teks)

      if (!jenis) {
        const reply = await jawabDenganGemini(teks)

        return res.json({
          reply,
          tahap: 'umum'
        })
      }

      const data = {
        bruto: ambilAngka(teks, 'bruto'),
        neto: ambilAngka(teks, 'neto'),
        tara: ambilAngka(teks, 'tara')
      }

      const lengkap =
        jenis === 'tara'
          ? data.bruto !== null && data.neto !== null
          : jenis === 'neto'
            ? data.bruto !== null && data.tara !== null
            : data.neto !== null && data.tara !== null

      if (!lengkap) {
        return res.json({
          reply: 'Aku belum menemukan angka yang lengkap. Tuliskan nilai Bruto, Neto, atau Tara dengan jelas, ya.',
          tahap: 'umum'
        })
      }

      if (Object.values(data).some(
        nilai => nilai !== null && (!Number.isFinite(nilai) || nilai < 0)
      )) {
        return res.json({
          reply: 'Nilai berat harus berupa angka yang tidak negatif. Coba periksa kembali soalmu.',
          tahap: 'umum'
        })
      }

      sesi = {
        jenis,
        data,
        tahap: 'rumus'
      }

      simpanSesi(sessionId, sesi)

      const diketahui = Object.entries(data)
        .filter(([, nilai]) => nilai !== null)
        .map(([nama, nilai]) => `${namaBesaran(nama)} = ${nilai} kg`)
        .join('\n')

      return res.json({
        reply: `Diketahui:\n${diketahui}\n\nDitanyakan: ${namaBesaran(jenis)}.\n\nMenurutmu, rumus apa yang tepat untuk mencari ${namaBesaran(jenis)}?`,
        tahap: 'rumus'
      })
    }

    // Memperpanjang masa sesi ketika siswa aktif.
    simpanSesi(sessionId, sesi)

    // TAHAP 2: Memeriksa rumus.
    if (sesi.tahap === 'rumus') {
      if (!periksaRumus(sesi.jenis, teks)) {
        return res.json({
          reply: `Belum tepat. Ingat hubungan Bruto = Neto + Tara. Coba tuliskan rumus untuk mencari ${namaBesaran(sesi.jenis)}.`,
          tahap: 'rumus'
        })
      }

      sesi.tahap = 'hitung'
      simpanSesi(sessionId, sesi)

      const operasi = operasiUntuk(sesi.jenis, sesi.data)

      return res.json({
        reply: `Betul! Rumusmu sudah tepat.\n\nSekarang masukkan angkanya:\n${namaBesaran(sesi.jenis)} = ${operasi} = ... kg\n\nBerapa hasil perhitungannya?`,
        tahap: 'hitung'
      })
    }

    // TAHAP 3: Memeriksa hasil perhitungan.
    if (sesi.tahap === 'hitung') {
      const jawaban = ambilJawabanAngka(teks)
      const hasil = hitung(sesi.jenis, sesi.data)

      if (
        !Number.isFinite(jawaban) ||
        Math.abs(jawaban - hasil) > 0.000001
      ) {
        return res.json({
          reply: `Belum tepat. Tidak apa-apa, ayo coba lagi. Hitung kembali ${operasiUntuk(sesi.jenis, sesi.data)}. Berapa hasilnya?`,
          tahap: 'hitung'
        })
      }

      const operasi = operasiUntuk(sesi.jenis, sesi.data)

      sesi.tahap = 'selesai'
      simpanSesi(sessionId, sesi)

      return res.json({
        reply: `Hebat! Jawabanmu benar.\n\n${namaBesaran(sesi.jenis)} = ${operasi} = ${hasil} kg.\n\nJadi, ${namaBesaran(sesi.jenis)} pada soal tersebut adalah ${hasil} kg.\n\nKamu bisa mengirim soal cerita baru untuk mencoba lagi.`,
        tahap: 'selesai'
      })
    }

    return res.json({
      reply: 'Silakan kirim soal cerita baru untuk mulai latihan lagi.',
      tahap: 'selesai'
    })

  } catch (error) {
    console.error('Kesalahan server:', error)

    res.status(500).json({
      error: 'Terjadi kesalahan pada server. Silakan coba lagi.'
    })
  }
})

// Gemini untuk pertanyaan konsep.
async function jawabDenganGemini(message) {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('API Key Gemini belum tersedia.')
  }

  const response = await fetch(
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': process.env.GEMINI_API_KEY
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{
            text: `Kamu adalah Asisten Belajar Matematika SMP kelas 8.
Ajarkan Bruto, Neto, dan Tara dengan bahasa Indonesia sederhana.
Gunakan contoh kehidupan sehari-hari.
Bimbing siswa melalui pertanyaan singkat.
Jangan langsung memberikan jawaban akhir soal latihan.
Tetap fokus pada materi Bruto, Neto, dan Tara.`
          }]
        },
        contents: [{
          role: 'user',
          parts: [{ text: message }]
        }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 400
        }
      })
    }
  )

  if (!response.ok) {
    const detail = await response.text()
    console.error('Gemini:', detail)
    throw new Error('Gemini gagal memberikan jawaban.')
  }

  const hasil = await response.json()

  const reply = hasil.candidates?.[0]?.content?.parts
    ?.map(bagian => bagian.text || '')
    .join('')
    .trim()

  if (!reply) {
    throw new Error('Jawaban Gemini kosong.')
  }

  return reply
}

app.listen(PORT, () => {
  console.log(`Server berjalan di port ${PORT}`)
})
