import express from 'express';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import Jimp from 'jimp';
import cors from 'cors';

const UPLOAD_DIR = path.resolve('uploads');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const app = express();
const upload = multer({ dest: UPLOAD_DIR });  // Set upload destination, multer initialized here and it uploads file to disk
app.use(cors()); // Enable CORS for all routes
async function processImage(imagePath) {
  try {
    console.log('processImage: reading', imagePath);
    const image = await Jimp.read(imagePath);
    console.log('processImage: image loaded');
    return image;
  } catch (err) {
    console.error('processImage: Error reading image:', err);
    throw err;
  }
}
app.get('/', (req, res) => {
  res.status(200).json({ 
    status: 'healthy',
    service: 'image-resizer',
    version: '1.0.0'
  });
});

// Health check alternative endpoint
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok' });
});

//The incoming file is in HTTP multipart/form-data format multer reads it and extracts it and saves it to disk(uploads)
app.post('/resize', upload.single('image'), async (req, res) => {  //multer puts file info on req.file
  try {
    if (!req.file) return res.status(400).json({ error: 'No image uploaded' });

    const width = parseInt(req.body.width, 10);
    const height = parseInt(req.body.height, 10);
    if (!Number.isInteger(width) || width <= 0 || !Number.isInteger(height) || height <= 0) {
      return res.status(400).json({ error: 'width and height must be positive integers' });
    }

    const imagePath = req.file.path;
    const outputPath = path.join(UPLOAD_DIR, `resized_${req.file.filename}.jpg`);

    console.log('Attempting to read image:', imagePath);
    const image = await processImage(imagePath);

    await image
      .resize(width, height) // older Jimp versions use (width, height)  actual resize happens here
      .quality(80)
      .writeAsync(outputPath);

    console.log('Image resized and saved to:', outputPath);

    const absoluteOutput = path.resolve(outputPath);
    res.sendFile(absoluteOutput, {}, (sendErr) => {
      try { fs.unlinkSync(imagePath); } catch (_) {}
      try { fs.unlinkSync(outputPath); } catch (_) {}
      if (sendErr) console.error('sendFile error:', sendErr);
    });
  } catch (err) {
    console.error('Unhandled /resize error:', err);
    res.status(500).json({ error: String(err) });
  }
});
app.listen(3000, '0.0.0.0', () => {
  console.log('✅ Server running on 0.0.0.0:3000');
  console.log('Health check endpoint: http://0.0.0.0:3000/');
});
