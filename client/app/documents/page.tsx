
import Link from "next/link";

export default function DocumentsPage() {
  return (
    <main className="min-h-screen bg-[#0b120e] text-[#edf4ee]">
      <header className="flex h-[76px] items-center justify-between border-b border-[#26372b] px-6">
        <Link href="/" className="text-xl font-bold">
          Talk<span className="text-[#91e52d]">PDF</span>
        </Link>

        <Link
          href="/"
          className="rounded-lg border border-[#344638] px-4 py-2 text-sm hover:border-[#91e52d]"
        >
          Back to workspace
        </Link>
      </header>

      <section className="mx-auto max-w-5xl px-6 py-12">
        <h1 className="text-3xl font-bold">My documents</h1>
        <p className="mt-2 text-sm text-[#91a095]">
          Manage your uploaded PDFs and continue chatting with them.
        </p>

        <div className="mt-10 rounded-2xl border border-dashed border-[#344638] bg-[#111d16] p-12 text-center">
          <div className="text-4xl text-[#91e52d]">▤</div>

          <h2 className="mt-4 text-lg font-semibold">
            Your documents will appear here
          </h2>

          <p className="mt-2 text-sm text-[#91a095]">
            Upload a PDF to start building your document library.
          </p>

          <Link
            href="/"
            className="mt-6 inline-block rounded-xl bg-[#91e52d] px-6 py-3 text-sm font-bold text-[#10200d] hover:bg-[#a5f34a]"
          >
            Upload a PDF
          </Link>
        </div>
      </section>
    </main>
  );
}
