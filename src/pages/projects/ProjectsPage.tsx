// /app/projects: the project list, and /app/projects/:id for one project.
import { Route, Routes } from "react-router-dom";
import ProjectList from "./ProjectList";
import ProjectDetail from "./ProjectDetail";

export default function ProjectsPage() {
  return (
    <Routes>
      <Route index element={<ProjectList />} />
      <Route path=":id/*" element={<ProjectDetail />} />
    </Routes>
  );
}
