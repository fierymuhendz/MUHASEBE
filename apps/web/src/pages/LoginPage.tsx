import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

export function LoginPage() {
  const navigate = useNavigate();

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    // Kimlik doğrulama backend aşamasında bağlanacak.
    navigate('/');
  }

  return (
    <form onSubmit={onSubmit} className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
      <div className="mb-6 text-center">
        <span className="mx-auto grid size-10 place-items-center rounded-xl bg-brand-600 text-lg font-bold text-white">M</span>
        <h1 className="mt-3 text-xl font-semibold">Muhasebe'ye giriş</h1>
      </div>
      <label className="block text-sm font-medium text-slate-700">
        E-posta
        <input type="email" required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-brand-500" />
      </label>
      <label className="mt-4 block text-sm font-medium text-slate-700">
        Şifre
        <input type="password" required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-brand-500" />
      </label>
      <button type="submit" className="mt-6 w-full rounded-lg bg-brand-600 py-2 font-medium text-white hover:bg-brand-700">
        Giriş yap
      </button>
    </form>
  );
}
