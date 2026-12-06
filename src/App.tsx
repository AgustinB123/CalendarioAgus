import { mockCategories } from './data/mockCategories'

export default function App() {
  return (
    <main className="mx-auto min-h-dvh w-full max-w-3xl p-4">
      <h1 className="text-2xl font-bold">mi-Calendario</h1>
      <ul className="mt-4 flex flex-wrap gap-2">
        {mockCategories.map((category) => (
          <li key={category.id} className="flex items-center gap-2 rounded-full border px-3 py-1 text-sm">
            <span className="size-3 rounded-full" style={{ backgroundColor: category.color }} />
            {category.name}
          </li>
        ))}
      </ul>
    </main>
  )
}
