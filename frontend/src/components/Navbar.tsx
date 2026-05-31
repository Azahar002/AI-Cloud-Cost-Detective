import { Link, useNavigate } from 'react-router-dom'

export default function Navbar() {
  const navigate = useNavigate()
  const email = localStorage.getItem('email')

  function logout() {
    localStorage.removeItem('token')
    localStorage.removeItem('email')
    navigate('/login')
  }

  return (
    <nav className="bg-gray-900 border-b border-gray-700 px-6 py-4 flex items-center justify-between">
      <Link to="/" className="text-blue-400 font-bold text-lg tracking-tight">
        Cloud Cost Detective
      </Link>
      <div className="flex items-center gap-6">
        <Link to="/" className="text-gray-300 hover:text-white text-sm transition-colors">
          Dashboard
        </Link>
        <Link to="/history" className="text-gray-300 hover:text-white text-sm transition-colors">
          History
        </Link>
        <span className="text-gray-500 text-sm hidden sm:block">{email}</span>
        <button
          onClick={logout}
          className="text-sm text-red-400 hover:text-red-300 transition-colors"
        >
          Logout
        </button>
      </div>
    </nav>
  )
}
