export const daftarSoal = [
  {
    soal: 'Sebuah karung beras memiliki bruto 12 kg. Jika tara 2 kg, berapakah netonya?',
    jawaban: '10',
    petunjuk: 'Neto = Bruto - Tara'
  },
  {
    soal: 'Sebuah kotak makanan memiliki bruto 5 kg dan neto 4,5 kg. Berapakah taranya?',
    jawaban: '0.5',
    petunjuk: 'Tara = Bruto - Neto'
  },
  {
    soal: 'Sebuah kemasan memiliki neto 8 kg dan tara 2 kg. Berapakah brutonya?',
    jawaban: '10',
    petunjuk: 'Bruto = Neto + Tara'
  }
]

export function ubahJawabanMenjadiAngka(jawaban) {
  return Number(jawaban.trim().replace(',', '.'))
}

export function jawabanTepat(jawaban, jawabanBenar) {
  const nilaiJawaban = ubahJawabanMenjadiAngka(jawaban)
  const nilaiBenar = ubahJawabanMenjadiAngka(jawabanBenar)

  return Number.isFinite(nilaiJawaban)
    && Math.abs(nilaiJawaban - nilaiBenar) < 0.001
}
