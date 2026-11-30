import { useAuth } from "../context/AuthContext";

export default function CustomerPage() {
  const { user, logout } = useAuth();
  return (
    <main className="container">
      <h1>Customer Dashboard</h1>
      <p>Signed in as {user.email}</p>
      <button className="button" onClick={logout}>Sign out</button>
    </main>
  );
}