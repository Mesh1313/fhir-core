import { usePatientId } from './navigation'
import PatientList from './PatientList'
import PatientPage from './PatientPage'

export default function App() {
  const id = usePatientId()
  return <main>{id ? <PatientPage key={id} id={id} /> : <PatientList />}</main>
}
