# Basic Terra Draw with Google Maps API Sample

This sample demonstrates a basic implementation of Terra Draw with the Google Maps JavaScript API. It includes various drawing modes such as Point, LineString, Polygon, Rectangle, Circle, and Freehand.

## Enhanced Features

- Individual color customization for each shape
- Geolocation button to center map on current location
- Coordinate input for precise map centering
- Hybrid map view with labels
- Export drawings to SVG
- Local storage persistence
- Collaborative editing via backend (shared across users)

![Roadmap View](./screenshots/draw-roadmap.png)
![Satellite View](./screenshots/draw-satellite.png)

# Google Maps JavaScript Sample

This sample is generated from @googlemaps/js-samples located at
https://github.com/googlemaps-samples/js-api-samples.

## Setup

### Before starting run:

`$npm i`

### Run an example on a local web server

First `cd` to the folder for the sample to run, then:

`$npm start`

### Build an individual example

From `samples/`:

`$npm run build --workspace=sample-name/`

### Build all of the examples.

From `samples/`:
`$npm run build-all`

## Production Deployment on CyberPanel

1. **Create a Node.js Website in CyberPanel:**
   - Log into CyberPanel
   - Go to Websites > Create Website
   - Select "Node.js" as the website type
   - Set domain and other details

2. **Set up MySQL Database:**
   - In CyberPanel, go to Databases > MySQL Databases
   - Create a new database and user
   - Note down the credentials

3. **Upload Files:**
   - Upload the entire project to your CyberPanel website directory
   - Or use Git if your server supports it

4. **Configure Environment Variables:**
   - Copy `.env.example` to `.env`
   - Fill in your MySQL credentials:
     ```
     DB_HOST=localhost
     DB_USER=your_db_user
     DB_PASSWORD=your_db_password
     DB_NAME=your_db_name
     PORT=3000
     ```

5. **Install Dependencies on Server:**
   - SSH into your server
   - Navigate to the website directory
   - Run `npm install`

6. **Start the Application:**
   - CyberPanel should handle starting the Node.js app
   - Or manually start with `npm run server`

7. **Test Collaborative Features:**
   - Open the app in multiple browsers/tabs
   - Draw shapes in one, reload the other to see shared drawings

## API Endpoints

- `GET /api/features` - Load shared features
- `POST /api/features` - Save shared features

## Technologies Used

- Google Maps JavaScript API
- TerraDraw library
- Express.js backend
- MySQL for production storage
- File storage for local development

## Feedback

For feedback related to this sample, please open a new issue on
[GitHub](https://github.com/googlemaps-samples/js-api-samples/issues).

