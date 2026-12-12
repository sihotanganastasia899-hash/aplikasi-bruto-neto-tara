// Server lokal: memakai handler yang sama dengan Vercel (api/chat.js),
// sehingga perilaku chatbot di komputer dan di Vercel identik.
const express = require('express')
const cors = require('cors')
require('dotenv').config()

const chat = require('./api/chat')

const app = express()
const PORT = process.env.PORT || 3001

app.use(cors())
app.use(express.json({ limit: '50kb' }))

app.get('/', (req, res) => {
  res.send('Backend Asisten Belajar Bruto, Neto, dan Tara aktif!')
})

app.all('/api/chat', chat)

app.listen(PORT, () => {
  console.log(`Server berjalan di port ${PORT}`)
})