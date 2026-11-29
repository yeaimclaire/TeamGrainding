import { ArrowRight, Monitor, Smartphone, Sprout } from "lucide-react";
import { Link } from "react-router-dom";
import { PageTitle } from "../components/ui";

const workspaces = [
  {
    to: "/petani",
    tone: "field",
    label: "Petani",
    description:
      "Catat kondisi tanaman, hasil panen, dan penanganan residu langsung dari HP.",
    icon: Smartphone,
  },
  {
    to: "/pengelola",
    tone: "office",
    label: "Pengelola",
    description:
      "Pantau lahan, bandingkan target dengan hasil panen, dan lihat tindak lanjut residu.",
    icon: Monitor,
  },
];

export function WorkspacePicker() {
  return (
    <div className="workspace-picker">
      <header className="picker-bar">
        <span className="brand">
          <span className="brand-mark">
            <Sprout size={20} aria-hidden="true" />
          </span>{" "}
          Grainding
        </span>
      </header>
      <main className="picker-main">
        <div className="picker-intro">
          <PageTitle
            eyebrow={<span className="demo-pill">Sesi demonstrasi</span>}
            title="Pilih ruang kerja"
            description="Kedua ruang kerja memakai data contoh yang sama. Pilih sesuai peran Anda."
          />
        </div>
        <div className="picker-options">
          {workspaces.map(({ to, label, description, tone, icon: Icon }) => (
            <Link
              key={label}
              to={to}
              className={`picker-card picker-card-${tone}`}
            >
              <span className="picker-icon">
                <Icon size={24} aria-hidden="true" />
              </span>
              <div className="picker-text">
                <h2>{label}</h2>
                <p>{description}</p>
              </div>
              <span className="picker-go" aria-hidden="true">
                <ArrowRight size={20} className="picker-arrow" />
              </span>
            </Link>
          ))}
        </div>
      </main>
    </div>
  );
}
