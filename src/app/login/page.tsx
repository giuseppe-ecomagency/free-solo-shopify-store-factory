export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  const { error, next } = await searchParams;
  return (
    <main className="min-h-screen grid place-items-center bg-neutral-50">
      <form action="/api/login" method="post" className="w-full max-w-sm bg-white border border-neutral-200 rounded-xl p-8 grid gap-4">
        <h1 className="text-xl font-semibold">Free Solo · Store Factory</h1>
        <input type="hidden" name="next" value={next ?? "/dashboard"} />
        <label className="grid gap-1 text-sm">Password<input name="password" type="password" required autoFocus className="border rounded-md px-3 py-2" /></label>
        {error === "locked" ? <p className="text-sm text-red-700">Troppi tentativi: accesso bloccato per 15 minuti.</p> : error ? <p className="text-sm text-red-700">Password errata.</p> : null}
        <button className="bg-neutral-900 text-white rounded-md py-2">Accedi</button>
      </form>
    </main>
  );
}
