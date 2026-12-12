const fs = require('fs')
const path = require('path')

const PROMPT_ASISTEN = fs.readFileSync(
  path.join(__dirname, '..', 'prompt-rmt.txt'),
  'utf8'
)

const BATAS_JAWABAN = 600
const MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash'

const originDiizinkan = process.env.FRONTEND_ORIGIN
  ? process.env.FRONTEND_ORIGIN.split(',').map(origin => origin.trim())
  : [
      'https://aplikasi-bruto-neto-tara.vercel.app',
      'http://localhost:5173',
      'http://localhost:5174'
    ]

// "netto" (dua t) juga dikenali.
const POLA_NAMA = { bruto: 'bruto', neto: 'net{1,2}o', tara: 'tara' }

function ambilAngka(teks, nama) {
  const pola = new RegExp(
    '\\b' + POLA_NAMA[nama] + '\\s*(?:=|:)?\\s*(\\d+(?:[.,]\\d+)?)',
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

// Ambil angka TERAKHIR agar "8 - 7 = 1" terbaca sebagai 1.
function ambilJawabanAngka(teks) {
  const semua = teks.match(/\d+(?:[.,]\d+)?/g)
  return semua ? Number(semua[semua.length - 1].replace(',', '.')) : NaN
}

function adalahPertanyaan(teks) {
  return (
    teks.includes('?') ||
    /\b(apa|apakah|kenapa|mengapa|bagaimana|gimana|siapa|kapan|maksud)\b/i.test(teks)
  )
}
function konteksSoal(state) {
  const data = Object.entries(state.data)
    .filter(([, nilai]) => nilai !== null)
    .map(([nama, nilai]) => `${namaBesaran(nama)} = ${nilai} kg`)
    .join(', ')
  const tahap =
    state.tahap === 'rumus'
      ? 'siswa sedang memilih rumus'
      : 'siswa sedang menghitung'

  return `\n\nSOAL YANG SEDANG DIBAHAS: ${data}. Yang dicari: ${namaBesaran(state.jenis)}. Tahap: ${tahap}. Jawab pertanyaan siswa dengan singkat tanpa memberi jawaban akhir, lalu ajak siswa kembali ke langkah ini.`
}

// Riwayat dari frontend diubah ke format Gemini (maksimal 10 pesan).
function susunRiwayat(history) {
  const hasil = []

  for (const h of (Array.isArray(history) ? history : []).slice(-10)) {
    if (!h || typeof h.text !== 'string' || !h.text.trim()) continue

    const role = h.role === 'assistant' ? 'model' : 'user'
    const teks = h.text.slice(0, 1500)
    const terakhir = hasil[hasil.length - 1]

    if (terakhir && terakhir.role === role) {
      terakhir.parts[0].text += '\n' + teks
    } else {
      hasil.push({ role, parts: [{ text: teks }] })
    }
  }

  while (hasil.length && hasil[0].role !== 'user') hasil.shift()
  while (hasil.length && hasil[hasil.length - 1].role === 'user') hasil.pop()

  return hasil
}

async function jawabDenganGemini(message, history = [], konteks = '') {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('API Key Gemini belum tersedia.')
  }

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': process.env.GEMINI_API_KEY
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: PROMPT_ASISTEN + konteks }]
        },
        contents: [
          ...susunRiwayat(history),
          { role: 'user', parts: [{ text: message.slice(0, 1000) }] }
        ],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: BATAS_JAWABAN,
          // Tanpa ini, proses "berpikir" Gemini 2.5 bisa menghabiskan
          // jatah token sehingga jawaban kosong.
          thinkingConfig: { thinkingBudget: 0 }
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
    const { message, state: stateMasuk, history } = req.body || {}

    if (typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ error: 'Pesan tidak boleh kosong.' })
    }

    const teks = message.trim()
    let state = stateMasuk

    // Perbaikan: 'selesai' kini termasuk tahap yang valid.
    if (
      state &&
      (
        !['rumus', 'hitung', 'selesai'].includes(state.tahap) ||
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
    const soalBaru = tentukanJenis(teks) !== null

    if (!state || state.tahap === 'selesai' || soalBaru) {
      const jenis = tentukanJenis(teks)

      if (!jenis) {
        const reply = await jawabDenganGemini(teks, history)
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

      state = { jenis, data, tahap: 'rumus', salah: 0 }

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

    const salahSebelumnya =
      Number.isInteger(state.salah) && state.salah >= 0 ? state.salah : 0

    // TAHAP 2: Memeriksa rumus.
    if (state.tahap === 'rumus') {
      if (!periksaRumus(state.jenis, teks)) {
        // Siswa bertanya, bukan menjawab: jawab singkat, tahap tetap.
if (adalahPertanyaan(teks) && !teks.includes('=')) {
          const reply = await jawabDenganGemini(teks, history, konteksSoal(state))
          return kirim(res, reply, state)
        }

        const salah = salahSebelumnya + 1
        state = { ...state, salah }
        const dicari = namaBesaran(state.jenis)

        let balasan
        if (salah === 1) {
          balasan = `Belum tepat. Ingat hubungan Bruto = Neto + Tara. Coba tuliskan rumus untuk mencari ${dicari}.`
        } else if (salah === 2) {
          balasan = `Belum tepat. Bruto adalah berat seluruhnya, yaitu Neto ditambah Tara. Pada soal ini yang dicari ${dicari}. Bagian mana yang sudah diketahui? Coba tuliskan rumusnya.`
        } else {
          balasan = `Hampir! Ini bantuannya: ${rumusUntuk(state.jenis)}. Coba tuliskan rumus itu dengan tanda =.`
        }

        return kirim(res, balasan, state)
      }

      state = { ...state, tahap: 'hitung', salah: 0 }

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

if (!Number.isFinite(jawaban) && adalahPertanyaan(teks)) {
        const reply = await jawabDenganGemini(teks, history, konteksSoal(state))
        return kirim(res, reply, state)
      }

      if (
        !Number.isFinite(jawaban) ||
        Math.abs(jawaban - hasil) > 0.000001
      ) {
        state = { ...state, salah: salahSebelumnya + 1 }

        return kirim(
          res,
          `Belum tepat. Tidak apa-apa, ayo coba lagi. Hitung kembali ${operasi}. Berapa hasilnya?`,
          state
        )
      }

      const jenis = state.jenis
      state = { ...state, tahap: 'selesai', salah: 0 }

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