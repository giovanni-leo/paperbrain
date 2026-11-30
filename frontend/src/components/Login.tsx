import { useState } from "react";
import type { Credentials } from "../lib/types";

export function Login({
  onLogin,
  error,
}: {
  onLogin: (creds: Credentials) => void;
  error: string | null;
}) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    onLogin({ username, password });
  }

  return (
    <div className="login-screen">
      <form className="login-card" onSubmit={handleSubmit}>
        <h1>Paperbrain</h1>
        <p className="muted">Accedi al tuo archivio</p>
        <label>
          Utente
          <input value={username} onChange={(e) => setUsername(e.target.value)} autoFocus />
        </label>
        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error && <p className="error">{error}</p>}
        <button type="submit">Entra</button>
      </form>
    </div>
  );
}
