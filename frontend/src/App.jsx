import { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import './App.css'
import {
  daftarSoal,
  jawabanTepat,
  ubahJawabanMenjadiAngka
} from './latihan'

const MAKS_PERCOBAAN = 3

// Merapikan format Markdown dari jawaban AI.
function rapikanPesan(teks) {
  return String(teks || '')
    .replace(/\\([\\`*_{}\[\]()#+\-.!>])/g, '$1')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#x20;/gi, ' ')
    .replace(/\r\n/g, '\n')
    .trim()
}

// crypto.randomUUID hanya ada di HTTPS/localhost; sediakan cadangan.
function buatIdSesi() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID()
  }
  return `sesi-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function App() {
  const [halaman, setHalaman] = useState('Beranda')
  const [nomorSoal, setNomorSoal] = useState(0)
  const [jawaban, setJawaban] = useState('')
  const [jumlahBenar, setJumlahBenar] = useState(0)
  const [jumlahSalah, setJumlahSalah] = useState(0)
  const [percobaan, setPercobaan] = useState(0)
  const [perluLanjut, setPerluLanjut] = useState(false)
  const [pesanChat, setPesanChat] = useState([])
  const [inputChat, setInputChat] = useState('')
  const [sedangMemuat, setSedangMemuat] = useState(false)
  const [pesanJawaban, setPesanJawaban] = useState('')
  const [chatState, setChatState] = useState(null)

  const [sessionId] = useState(buatIdSesi)

  const mulaiLatihan = () => {
    setNomorSoal(0)
    setJumlahBenar(0)
    setJumlahSalah(0)
    setPercobaan(0)
    setPerluLanjut(false)
    setJawaban('')
    setPesanJawaban('')
    setHalaman('Latihan')
  }

  // Pindah ke soal berikutnya dan mencatat benar atau salah.
  const soalBerikutnya = (benar) => {
    if (benar) {
      setJumlahBenar((n) => n + 1)
    } else {
      setJumlahSalah((n) => n + 1)
    }

    setJawaban('')
    setPesanJawaban('')
    setPercobaan(0)
    setPerluLanjut(false)

    if (nomorSoal === daftarSoal.length - 1) {
      setHalaman('Hasil Belajar')
    } else {
      setNomorSoal((n) => n + 1)
    }
  }

  const periksaJawaban = () => {
    const nilaiJawaban = ubahJawabanMenjadiAngka(jawaban)

    if (!Number.isFinite(nilaiJawaban)) {
      setPesanJawaban('Masukkan angka saja, misalnya 10 atau 0.5.')
      return
    }

    if (jawabanTepat(jawaban, daftarSoal[nomorSoal].jawaban)) {
      soalBerikutnya(true)
      return
    }

    const percobaanBaru = percobaan + 1
    setPercobaan(percobaanBaru)

    if (percobaanBaru >= MAKS_PERCOBAAN) {
      setPesanJawaban(
        `Belum tepat. Jawaban yang benar: ${daftarSoal[nomorSoal].jawaban}. Yuk lanjut ke soal berikutnya.`
      )
      setPerluLanjut(true)
    } else {
      setPesanJawaban(
        `Belum tepat (percobaan ${percobaanBaru} dari ${MAKS_PERCOBAAN}). Coba ingat: ${daftarSoal[nomorSoal].petunjuk}`
      )
    }
  }

  const kirimPesan = async () => {
    if (!inputChat.trim() || sedangMemuat) return

    const pertanyaan = inputChat.trim()

    // Riwayat dikirim agar asisten ingat percakapan sebelumnya.
    // Pesan galat tidak ikut dikirim.
    const riwayat = pesanChat
      .filter((pesan) => !pesan.galat)
      .slice(-10)
      .map((pesan) => ({ role: pesan.role, text: pesan.text }))

    setPesanChat((sebelumnya) => [
      ...sebelumnya,
      { role: 'user', text: pertanyaan }
    ])

    setInputChat('')
    setSedangMemuat(true)

    try {
      const apiUrl = (
        import.meta.env.VITE_API_URL || 'http://localhost:3001'
      ).replace(/\/$/, '')

      const response = await fetch(`${apiUrl}/api/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          message: pertanyaan,
          sessionId,
          state: chatState,
          history: riwayat
        })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(
          data.error || `Server memberikan status ${response.status}`
        )
      }

      if (!data.reply) {
        throw new Error('Jawaban dari Asisten Belajar kosong.')
      }

      setChatState(data.state || null)

      setPesanChat((sebelumnya) => [
        ...sebelumnya,
        {
          role: 'assistant',
          text: data.reply
        }
      ])
    } catch (error) {
      console.error('Kesalahan chatbot:', error)

      setPesanChat((sebelumnya) => [
        ...sebelumnya,
        {
          role: 'assistant',
          galat: true,
          text: `Maaf, Asisten Belajar belum dapat terhubung. ${error.message}`
        }
      ])
    } finally {
      setSedangMemuat(false)
    }
  }

  const sudahLatihan = jumlahBenar + jumlahSalah > 0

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
            <p>
              Bruto adalah berat keseluruhan suatu barang beserta kemasannya.
            </p>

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

            <p>
              Soal {nomorSoal + 1} dari {daftarSoal.length}
            </p>

            <h3>{daftarSoal[nomorSoal].soal}</h3>
            <p>Petunjuk: {daftarSoal[nomorSoal].petunjuk}</p>

            <input
              type="text"
              value={jawaban}
              onChange={(e) => setJawaban(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && jawaban.trim() && !perluLanjut) {
                  periksaJawaban()
                }
              }}
              aria-label="Jawaban latihan"
              placeholder="Masukkan jawaban..."
              disabled={perluLanjut}
            />

            {pesanJawaban && (
              <p className="pesan-jawaban" role="alert">
                {pesanJawaban}
              </p>
            )}

            {perluLanjut ? (
              <button
                className="tombol-utama"
                onClick={() => soalBerikutnya(false)}
              >
                {nomorSoal === daftarSoal.length - 1
                  ? 'Lihat Hasil'
                  : 'Soal Berikutnya'}
              </button>
            ) : (
              <button
                className="tombol-utama"
                onClick={periksaJawaban}
                disabled={!jawaban.trim()}
              >
                Periksa Jawaban
              </button>
            )}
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

                  {pesan.role === 'assistant' ? (
                    <div className="isi-pesan">
                      <ReactMarkdown>
                        {rapikanPesan(pesan.text)}
                      </ReactMarkdown>
                    </div>
                  ) : (
                    <p className="isi-pesan">{pesan.text}</p>
                  )}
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
            {sudahLatihan ? (
              <>
                <div className="ikon-hasil">🏆</div>
                <p className="label">HASIL PEMBELAJARAN</p>
                <h2>Hore! Latihan Selesai!</h2>

                <p>
                  Kamu sudah menyelesaikan latihan Bruto, Neto, dan Tara.
                </p>

                <div className="nilai-kartu">
                  <p>Nilai Akhir</p>

                  <h1>
                    {Math.round((jumlahBenar / daftarSoal.length) * 100)}
                  </h1>

                  <p>
                    {jumlahBenar === daftarSoal.length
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
                    <h3>{jumlahSalah}</h3>
                    <p>Jawaban Salah</p>
                  </div>
                </div>
              </>
            ) : (
              <>
                <h2>Hasil Belajar</h2>
                <p>Kamu belum mengerjakan latihan. Yuk, mulai dulu!</p>
                <button className="tombol-utama" onClick={mulaiLatihan}>
                  Mulai Latihan
                </button>
              </>
            )}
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