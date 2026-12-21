export function SignOut() {
  return (
    <form action="/auth/signout" method="post">
      <button className="min-h-12 text-base font-semibold text-indigo-800 underline">Sign out</button>
    </form>
  );
}
