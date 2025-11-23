import { useState } from 'react';
import './App.css';

function App() {
  const [file, setFile] = useState<File | null>(null);
  const [width, setWidth] = useState('');
  const [height, setHeight] = useState('');
  const [resizedImg, setResizedImg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return alert("Please select an image!");

    const formData = new FormData();
    formData.append('image', file);
    formData.append('width', width);
    formData.append('height', height);

    setLoading(true);
    setResizedImg(null);

    try {
      const response = await fetch('http://localhost:3000/resize', {
        method: 'POST',
        body: formData
      });

      if (!response.ok) throw new Error('Failed to resize image');
      const blob = await response.blob();
      setResizedImg(URL.createObjectURL(blob));
    } catch (error) {
      alert('Error: ' + (error as Error).message);
    }
    setLoading(false);
  };

  return (
    <div>
      <form className="form-container" onSubmit={handleSubmit}>
        <h2 className="form-title">
          <span role="img" aria-label="image">✨</span> Image Resizer
        </h2>
        <input
          type="file"
          accept="image/*"
          onChange={e => setFile(e.target.files?.[0] || null)}
        />
        <div className="input-row">
          <input
            type="text"
            placeholder="Width (px)"
            value={width}
            onChange={e => setWidth(e.target.value)}
          />
          <input
            type="text"
            placeholder="Height (px)"
            value={height}
            onChange={e => setHeight(e.target.value)}
          />
        </div>
        <button type="submit" disabled={loading}>
          {loading ? 'Resizing' : 'Resize Image'}
        </button>
        {resizedImg && (
          <div className="preview-container">
            <img src={resizedImg} alt="Resized" className="preview-img" />
            <br />
            <a
              href={resizedImg}
              download="resized-image.jpg"
              className="download-link"
            >
              ⬇️ Download
            </a>
          </div>
        )}
      </form>
    </div>
  );
}

export default App;