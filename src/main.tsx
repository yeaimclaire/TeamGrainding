import { createRoot } from "react-dom/client";
import {
  createBrowserRouter,
  redirect,
  RouterProvider,
} from "react-router-dom";
import type { LoaderFunctionArgs } from "react-router-dom";
import "./styles/tokens.css";
import "./styles/app.css";
import "./styles/workspaces.css";
import { AppState } from "./state";
import { AppShell, Account, MissingPage } from "./components/layout";
import { Home, ContextPage } from "./features/home";
import { HarvestList, HarvestDetail } from "./features/harvest";
import { ResidueList, ResidueScreen } from "./features/residue";
import { WorkspacePicker } from "./features/workspaces";
import { ManagerShell, ManagerMissing } from "./features/manager/layout";
import { ManagerDashboard } from "./features/manager/dashboard";
import {
  ManagerContext,
  ManagerPlan,
  ManagerResidue,
} from "./features/manager/detail";

function redirectFarmer({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  return redirect(`/petani${url.pathname}${url.search}`);
}

const router = createBrowserRouter([
  { path: "/", element: <WorkspacePicker /> },
  {
    path: "/petani",
    element: <AppShell />,
    children: [
      { index: true, element: <Home /> },
      { path: "konteks/:contextId", element: <ContextPage /> },
      { path: "panen", element: <HarvestList /> },
      { path: "panen/:planId", element: <HarvestDetail /> },
      { path: "residu", element: <ResidueList /> },
      { path: "residu/:residueId", element: <ResidueScreen /> },
      { path: "akun", element: <Account /> },
      { path: "*", element: <MissingPage /> },
    ],
  },
  {
    path: "/pengelola",
    element: <ManagerShell />,
    children: [
      { index: true, element: <ManagerDashboard /> },
      { path: "konteks/:id", element: <ManagerContext /> },
      { path: "panen/:id", element: <ManagerPlan /> },
      { path: "residu/:id", element: <ManagerResidue /> },
      { path: "*", element: <ManagerMissing /> },
    ],
  },
  ...["/konteks/*", "/panen/*", "/residu/*", "/akun"].map((path) => ({
    path,
    loader: redirectFarmer,
  })),
  { path: "*", loader: () => redirect("/") },
]);

createRoot(document.getElementById("root")!).render(
  <AppState>
    <RouterProvider router={router} />
  </AppState>,
);
