import { createRoot } from 'react-dom/client';
import { Component, ReactNode } from 'react';
import App from './App';
import 'maplibre-gl/dist/maplibre-gl.css';
import './styles.css';

class Boundary extends Component<{ children: ReactNode }, { error: string }> {
  state = { error: '' };
  static getDerivedStateFromError(e: Error) { return { error: e.message }; }
  render() {
    return this.state.error ? <div style={{ padding: 24 }}><h1>Ocorreu um erro</h1><p>{this.state.error}</p><p>Os seus dados continuam guardados.</p><button className="btn go" onClick={() => location.reload()}>Recarregar</button></div> : this.props.children;
  }
}
createRoot(document.getElementById('root')!).render(<Boundary><App /></Boundary>);
