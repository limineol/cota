import { render } from "@solidjs/web";
import { App } from "#app/app.tsx";
import "./styles.css";

const root = document.getElementById("root");
if (root === null) throw new Error("index.html has no #root to render into");

render(() => <App />, root);
