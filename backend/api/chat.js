
const BATAS_JAWABAN = 400

const originDiizinkan = process.env.FRONTEND_ORIGIN
  ? process.env.FRONTEND_ORIGIN.split(',').map(origin => origin.trim())
  : [
      'https://aplikasi-bruto-neto-tara.vercel.app',
      'http://localhost:5173',
      'http://localhost:5174'
    ]

function ambilAngka(teks, nama) {
  const pola = new RegExp(
    '\\b' + nama + '\\s*(?:=|:)?\\s*(\\d+(?:[.,]\\d+)?)',
    'i'
  )
  const hasil = teks.match(pola)
  return hasil ? Number(hasil[1].replace(',', '.')) : null
}

function tentukanJenis(teks) {
  const bruto = ambilAngka(teks, 'bruto')
  const neto = ambilAngka(teks, 'neto')
  const tara = ambilAngka(teks, 'tara')

  if (bruto !== null && neto !== null && tara === null) return 'tara'
  if (bruto !== null && tara !== null && neto === null) return 'neto'
  if (neto !== null && tara !== null && bruto === null) return 'bruto'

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
  const teks = jawaban.toLowerCase().replace(/\s/g, '').replace(/−/g, '-')

  const pilihan = {
    tara: ['tara=bruto-neto', 'bruto-neto=tara'],
    neto: ['neto=bruto-tara', 'bruto-tara=neto'],
    bruto: ['bruto=neto+tara', 'neto+tara=bruto']
  }

  return pilihan[jenis].some(rumus => teks.includes(rumus))
}

function ambilJawabanAngka(teks) {
  const cocok = teks.match(/-?\d+(?:[.,]\d+)?/)
  return cocok ? Number(cocok[0].replace(',', '.')) : NaN
}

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
          maxOutputTokens: BATAS_JAWABAN
        }
      })
    }
  )

  if (!response.ok) {
    console.error('Gemini:', await response.text())
    throw new Error('Gemini gagal memberikan jawaban.')
  }

  const hasil = await response.json()
  const reply = hasil.candidates?.[0]?.content?.parts
    ?.map(bagian => bagian.text || '')
    .join('')
    .trim()

  if (!reply) throw new Error('Jawaban Gemini kosong.')

  return reply
}

function kirim(res, reply, state = null) {
  return res.status(200).json({
    reply,
    tahap: state?.tahap || 'umum',
    state
  })
}

module.exports = async function handler(req, res) {
  const origin = req.headers.origin

  if (origin && !originDiizinkan.includes(origin)) {
    return res.status(403).json({
      error: 'Asal permintaan tidak diizinkan.'
    })
  }

  res.setHeader('Access-Control-Allow-Origin', origin || '*')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')

  if (req.method === 'OPTIONS') {
    return res.status(200).end()
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Metode tidak diizinkan.' })
  }

  try {
    const { message, state: stateMasuk } = req.body || {}

    if (typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ error: 'Pesan tidak boleh kosong.' })
    }

    const teks = message.trim()
    let state = stateMasuk

    if (
      state &&
      (
        !['rumus', 'hitung'].includes(state.tahap) ||
        !['bruto', 'neto', 'tara'].includes(state.jenis) ||
        !state.data ||
        !['bruto', 'neto', 'tara'].every(
          k => state.data[k] === null ||
            (typeof state.data[k] === 'number' && Number.isFinite(state.data[k]))
        )
      )
    ) {
      return res.status(400).json({ error: 'Data percakapan tidak valid.' })
    }

    // TAHAP 1: Membaca soal cerita.
    if (!state || state.tahap === 'selesai') {
      const jenis = tentukanJenis(teks)

      if (!jenis) {
        const reply = await jawabDenganGemini(teks)
        return kirim(res, reply)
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
        return kirim(res, 'Aku belum menemukan angka yang lengkap. Tuliskan nilai Bruto, Neto, atau Tara dengan jelas, ya.')
      }

      if (Object.values(data).some(
        nilai => nilai !== null && (!Number.isFinite(nilai) || nilai < 0)
      )) {
        return kirim(res, 'Nilai berat harus berupa angka yang tidak negatif. Coba periksa kembali soalmu.')
      }

      state = { jenis, data, tahap: 'rumus' }

      const diketahui = Object.entries(data)
        .filter(([, nilai]) => nilai !== null)
        .map(([nama, nilai]) => `${namaBesaran(nama)} = ${nilai} kg`)
        .join('\n')

      return kirim(
        res,
        `Diketahui:\n${diketahui}\n\nDitanyakan: ${namaBesaran(jenis)}.\n\nMenurutmu, rumus apa yang tepat untuk mencari ${namaBesaran(jenis)}?`,
        state
      )
    }

    // TAHAP 2: Memeriksa rumus.
    if (state.tahap === 'rumus') {
      if (!periksaRumus(state.jenis, teks)) {
        return kirim(
          res,
          `Belum tepat. Ingat hubungan Bruto = Neto + Tara. Coba tuliskan rumus untuk mencari ${namaBesaran(state.jenis)}.`,
          state
        )
      }

      state = { ...state, tahap: 'hitung' }

      return kirim(
        res,
        `Betul! Rumusmu sudah tepat.\n\nSekarang masukkan angkanya:\n${namaBesaran(state.jenis)} = ${operasiUntuk(state.jenis, state.data)} = ... kg\n\nBerapa hasil perhitungannya?`,
        state
      )
    }

    // TAHAP 3: Memeriksa hasil perhitungan.
    if (state.tahap === 'hitung') {
      const jawaban = ambilJawabanAngka(teks)
      const hasil = hitung(state.jenis, state.data)
      const operasi = operasiUntuk(state.jenis, state.data)

      if (
        !Number.isFinite(jawaban) ||
        Math.abs(jawaban - hasil) > 0.000001
      ) {
        return kirim(
          res,
          `Belum tepat. Tidak apa-apa, ayo coba lagi. Hitung kembali ${operasi}. Berapa hasilnya?`,
          state
        )
      }

      const jenis = state.jenis
      state = { ...state, tahap: 'selesai' }

      return kirim(
        res,
        `Hebat! Jawabanmu benar.\n\n${namaBesaran(jenis)} = ${operasi} = ${hasil} kg.\n\nJadi, ${namaBesaran(jenis)} pada soal tersebut adalah ${hasil} kg.\n\nKamu bisa mengirim soal cerita baru untuk mencoba lagi.`,
        state
      )
    }

    return kirim(res, 'Silakan kirim soal cerita baru untuk mulai latihan lagi.')
  } catch (error) {
    console.error('Kesalahan server:', error)
    return res.status(500).json({
      error: 'Terjadi kesalahan pada server. Silakan coba lagi.'
    })
  }
}
