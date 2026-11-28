import { ArrowUpRight, Monitor, Smartphone, Sprout } from "lucide-react";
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
            <Sprout size={24} aria-hidden="true" />
          </span>{" "}
          Grainding
        </span>
      </header>
      <main className="picker-main">
        <div className="picker-intro">
          <PageTitle title="Pilih ruang kerja" />
          <img
            className="picker-image"
            src="/images/kebun-tomat.jpg"
            width={1100}
            height={733}
            alt=""
            fetchPriority="high"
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
                <Icon size={25} aria-hidden="true" />
              </span>
              <div>
                <h2>{label}</h2>
                <p>{description}</p>
              </div>
              <ArrowUpRight
                size={22}
                aria-hidden="true"
                className="picker-arrow"
              />
            </Link>
          ))}
        </div>
      </main>
    </div>
  );
}
