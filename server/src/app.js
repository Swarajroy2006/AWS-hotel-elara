import express from 'express';
import cors from 'cors';
import { environment } from './config/environment.js';

const app = express();

app.use(cors({ origin: environment.clientUrl }));
app.use(express.json());

// Routes and middleware will be mounted here in future phases.

export default app;
