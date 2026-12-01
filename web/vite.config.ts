import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// FHIR_URL is the server's base URL, including the /fhir path.
const fhirUrl = new URL(process.env.FHIR_URL ?? 'http://127.0.0.1:8080/fhir')

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: { '/fhir': fhirUrl.origin },
  },
})
