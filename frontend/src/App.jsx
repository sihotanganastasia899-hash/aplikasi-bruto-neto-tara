
import { useState } from 'react'
import './App.css'
import {
  daftarSoal,
  jawabanTepat,
  ubahJawabanMenjadiAngka
} from './latihan'

function App() {
  const [halaman, setHalaman] = useState('Beranda')
  const [nomorSoal, setNomorSoal] = useState(0)
  const [jawaban, setJawaban] = useState('')
  const [jumlahBenar, setJumlahBenar] = useState(0)
  const [pesanChat, setPesanChat] = useState([])
  const [inputChat, setInputChat] = useState('')
  const [sedangMemuat, setSedangMemuat] = useState(false)
  const [pesanJawaban, setPesanJawaban] = useState('')

  // ID sesi untuk menjaga urutan percakapan chatbot.
  const [sessionId] = useState(
    () => `chat-${Date.now()}-${Math.random().toString(36).slice(2)}`
  )

  const mulaiLatihan = () => {
    setNomorSoal(0)
    setJumlahBenar(0)
    setJawaban('')
    setPesanJawaban('')
    setHalaman('Latihan')
  }

  const periksaJawaban = () => {
    const nilaiJawaban = ubahJawabanMenjadiAngka(jawaban)

    if (!Number.isFinite(nilaiJawaban)) {
      setPesanJawaban('Masukkan angka saja, misalnya 10 atau 0.5.')
      return
    }

    if (jawabanTepat(jawaban, daftarSoal[nomorSoal].jawaban)) {
      setJumlahBenar((sebelumnya) => sebelumnya + 1)
      setPesanJawaban('')

      if (nomorSoal === daftarSoal.length - 1) {
        setHalaman('Hasil Belajar')
      } else {
        setNomorSoal((sebelumnya) => sebelumnya + 1)
      }

      setJawaban('')
    } else {
      setPesanJawaban(
        `Belum tepat. Coba ingat: ${daftarSoal[nomorSoal].petunjuk}`
      )
    }
  }

  // Fungsi chatbot dengan sessionId.
  const kirimPesan = async () => {
    if (!inputChat.trim() || sedangMemuat) return

    const pertanyaan = inputChat.trim()

    setPesanChat((sebelumnya) => [
      ...sebelumnya,
      { role: 'user', text: pertanyaan }
    ])

    setInputChat('')
    setSedangMemuat(true)

    try {
      const apiUrl = (import.meta.env.VITE_API_URL || 'http://localhost:3001')
        .replace(/\/$/, '')
      const response = await fetch(`${apiUrl}/api/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          message: pertanyaan,
          sessionId: sessionId
        })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Asisten Belajar gagal menjawab.')
      }

      if (!data.reply) {
        throw new Error('Jawaban dari Asisten Belajar kosong.')
      }

      setPesanChat((sebelumnya) => [
        ...sebelumnya,
        { role: 'assistant', text: data.reply }
      ])

    } catch (error) {
      console.error('Kesalahan chatbot:', error)

      setPesanChat((sebelumnya) => [
        ...sebelumnya,
        {
          role: 'assistant',
          text: 'Maaf, Asisten Belajar belum dapat terhubung. Silakan coba lagi.'
        }
      ])
    } finally {
      setSedangMemuat(false)
    }
  }

  return (
    <div className="aplikasi">
      <header>
        <h1>Belajar Matematika</h1>
        <p>Bruto, Neto, dan Tara</p>
      </header>

      <nav>
        {[
          'Beranda',
          'Materi',
          'Contoh Soal',
          'Latihan',
          'Asisten Belajar',
          'Hasil Belajar'
        ].map((menu) => (
          <button
            key={menu}
            onClick={() => {
              if (menu === 'Latihan') {
                mulaiLatihan()
              } else {
                setHalaman(menu)
              }
            }}
            className={halaman === menu ? 'tombol-aktif' : ''}
          >
            {menu}
          </button>
        ))}
      </nav>

      <main>
        {halaman === 'Beranda' && (
          <section className="bagian-menu">
            <h2>Selamat Datang!</h2>
            <p>
              Yuk, belajar memahami Bruto, Neto, dan Tara
              melalui materi, contoh soal, dan latihan.
            </p>
            <button
              className="tombol-utama"
              onClick={() => setHalaman('Materi')}
            >
              Mulai Belajar
            </button>
          </section>
        )}

        {halaman === 'Materi' && (
          <section className="bagian-menu">
            <h2>Materi Bruto, Neto, dan Tara</h2>

            <h3>1. Bruto</h3>
            <p>Bruto adalah berat keseluruhan suatu barang beserta kemasannya.</p>

            <h3>2. Neto</h3>
            <p>Neto adalah berat bersih barang tanpa kemasan.</p>

            <h3>3. Tara</h3>
            <p>Tara adalah berat kemasan atau pembungkus barang.</p>

            <h3>Hubungan Ketiganya</h3>
            <p>Bruto = Neto + Tara</p>
            <p>Neto = Bruto - Tara</p>
            <p>Tara = Bruto - Neto</p>
          </section>
        )}

        {halaman === 'Contoh Soal' && (
          <section className="bagian-menu">
            <h2>Contoh Soal</h2>
            <p>
              Sebuah karung beras memiliki bruto 12 kg dan
              tara 2 kg. Berapakah netonya?
            </p>
            <p><strong>Diketahui:</strong></p>
            <p>Bruto = 12 kg</p>
            <p>Tara = 2 kg</p>
            <p><strong>Ditanyakan:</strong> Neto?</p>
            <p><strong>Penyelesaian:</strong></p>
            <p>Neto = Bruto - Tara</p>
            <p>Neto = 12 - 2 = 10 kg</p>
          </section>
        )}

        {halaman === 'Latihan' && (
          <section className="bagian-menu">
            <h2>Latihan Soal</h2>
            <p>Soal {nomorSoal + 1} dari 3</p>
            <p aria-live="polite">
              Kemajuan: {Math.round(((nomorSoal + 1) / daftarSoal.length) * 100)}%
            </p>

            <h3>{daftarSoal[nomorSoal].soal}</h3>
            <p>Petunjuk: {daftarSoal[nomorSoal].petunjuk}</p>

            <input
              type="text"
              value={jawaban}
              onChange={(e) => setJawaban(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && jawaban.trim()) periksaJawaban()
              }}
              aria-label="Jawaban latihan"
              placeholder="Masukkan jawaban..."
            />

            {pesanJawaban && (
              <p className="pesan-jawaban" role="alert">
                {pesanJawaban}
              </p>
            )}

            <button
              className="tombol-utama"
              onClick={periksaJawaban}
              disabled={!jawaban.trim()}
            >
              Periksa Jawaban
            </button>
          </section>
        )}

        {halaman === 'Asisten Belajar' && (
          <section className="bagian-menu">
            <h2>Asisten Belajar Bruto, Neto, dan Tara</h2>

            <p>
              Halo! Aku siap membantumu memahami materi.
              Yuk, bertanya!
            </p>

            <div className="daftar-chat">
              {pesanChat.map((pesan, index) => (
                <div
                  key={index}
                  className={
                    pesan.role === 'user'
                      ? 'pesan-siswa'
                      : 'pesan-asisten'
                  }
                >
                  <strong>
                    {pesan.role === 'user' ? 'Kamu' : 'Asisten Belajar'}
                  </strong>
                  <p>{pesan.text}</p>
                </div>
              ))}

              {sedangMemuat && (
                <p>Asisten Belajar sedang berpikir...</p>
              )}
            </div>

            <div className="form-chat">
              <input
                type="text"
                placeholder="Tuliskan pertanyaanmu..."
                value={inputChat}
                aria-label="Pertanyaan untuk Asisten Belajar"
                onChange={(e) => setInputChat(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') kirimPesan()
                }}
                disabled={sedangMemuat}
              />

              <button
                className="tombol-utama"
                onClick={kirimPesan}
                disabled={sedangMemuat || !inputChat.trim()}
              >
                Kirim
              </button>
            </div>
          </section>
        )}

        {halaman === 'Hasil Belajar' && (
          <section className="hasil-belajar">
            <div className="ikon-hasil">🏆</div>
            <p className="label">HASIL PEMBELAJARAN</p>
            <h2>Hore! Latihan Selesai!</h2>
            <p>
              Kamu sudah menyelesaikan latihan Bruto, Neto, dan Tara.
            </p>

            <div className="nilai-kartu">
              <p>Nilai Akhir</p>
              <h1>{Math.round((jumlahBenar / 3) * 100)}</h1>
              <p>
                {jumlahBenar === 3
                  ? 'Sangat Baik!'
                  : 'Tetap Semangat Belajar!'}
              </p>
            </div>

            <div className="statistik-hasil">
              <div>
                <h3>{jumlahBenar}</h3>
                <p>Jawaban Benar</p>
              </div>
              <div>
                <h3>{3 - jumlahBenar}</h3>
                <p>Jawaban Salah</p>
              </div>
            </div>
          </section>
        )}
      </main>

      <footer>
        Aplikasi Pembelajaran Bruto, Neto, dan Tara
      </footer>
    </div>
  )
}

export default App