/*
 * @license
 * Copyright 2025 Google LLC. All Rights Reserved.
 * SPDX-License-Identifier: Apache-2.0
 */

// [START maps_map_drawing_terradraw]
// [START maps_map_drawing_terradraw_libraries]
import { Loader } from '@googlemaps/js-api-loader';

import {
    TerraDraw,
    TerraDrawSelectMode,
    TerraDrawPointMode,
    TerraDrawLineStringMode,
    TerraDrawPolygonMode,
    TerraDrawRectangleMode,
    TerraDrawCircleMode,
    TerraDrawFreehandMode
} from 'terra-draw';
import { TerraDrawGoogleMapsAdapter } from 'terra-draw-google-maps-adapter';

// [END maps_map_drawing_terradraw_libraries]

const colorPalette = [
    "#E74C3C",
    "#FF0066",
    "#9B59B6",
    "#673AB7",
    "#3F51B5",
    "#3498DB",
    "#03A9F4",
    "#00BCD4",
    "#009688",
    "#27AE60",
    "#8BC34A",
    "#CDDC39",
    "#F1C40F",
    "#FFC107",
    "#F39C12",
    "#FF5722",
    "#795548"
];

const getRandomColor = () => colorPalette[Math.floor(Math.random() * colorPalette.length)] as `#${string}`;

const apiUrl = 'https://tu-backend.com/api/features/v1'; // Cambia 'https://tu-backend.com' por la URL de tu backend externo

// Load saved features from backend
async function loadSharedFeatures() {
  try {
    const response = await fetch(apiUrl);
    const data = await response.json();
    return data.features || [];
  } catch (error) {
    console.error('Error loading shared features:', error);
    // Fallback to localStorage
    alert('Backend failed. Using local storage as fallback.');
    const stored = localStorage.getItem('sharedFeatures');
    return stored ? JSON.parse(stored).features || [] : [];
  }
}

async function saveSharedFeatures(features: any[]) {
  try {
    await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'FeatureCollection', features }),
    });
  } catch (error) {
    console.error('Error saving shared features:', error);
    // Fallback to localStorage
    alert('Backend failed. Saving to local storage as fallback.');
    localStorage.setItem('sharedFeatures', JSON.stringify({ type: 'FeatureCollection', features }));
  }
}

function processSnapshotForUndo(snapshot: any[]): any[] {
    // console.log("Processing snapshot for undo:", snapshot);
    return snapshot.map(feature => {
        const newFeature = JSON.parse(JSON.stringify(feature));

        if (newFeature.properties.mode === 'rectangle') {
            // console.log("Processing rectangle for undo:", newFeature);
            newFeature.geometry.type = 'Polygon';
            newFeature.properties.mode = 'polygon';
        } else if (newFeature.properties.mode === 'circle') {
            // console.log("Processing circle for undo:", newFeature);
            newFeature.geometry.type = 'Polygon';
            // The radius is already in properties, so we just need to ensure the mode is correct for re-creation
            newFeature.properties.mode = 'circle';
        }
        return newFeature;
    });
}

function setupModeButtons(): void {
    const modeUI = document.getElementById('mode-ui');
    if (!modeUI) {
        return;
    }

    const modeButtons: { [key: string]: string } = {
        'select-mode': 'select',
        'point-mode': 'point',
        'linestring-mode': 'linestring',
        'polygon-mode': 'polygon',
        'rectangle-mode': 'rectangle',
        'circle-mode': 'circle',
        'freehand-mode': 'freehand',
        'clear-mode': 'static'
    };

    for (const buttonId in modeButtons) {
        const button = document.getElementById(buttonId);
        if (button) {
            button.onclick = () => {
                setActiveButton(buttonId);
                const modeName = modeButtons[buttonId];

                if (!draw) {
                    return;
                }
                if (modeName === 'static') {
                    draw.clear();
                    draw.setMode('static');
                } else if (modeName) {
                    draw.setMode(modeName);
                }
            };
        }
    }
}

function setActiveButton(buttonId: string): void {
    const buttons = document.querySelectorAll('.mode-button');
    const resizeButton = document.getElementById('resize-button');
    const isResizeActive = resizeButton?.classList.contains('active');

    buttons.forEach(button => {
        if (button.id !== 'resize-button') {
            button.classList.remove('active');
        }
    });

    const activeButton = document.getElementById(buttonId);
    if (activeButton) {
        activeButton.classList.add('active');
    }

    if (isResizeActive) {
        resizeButton?.classList.add('active');
    }
}

function initUI(): void {
    setActiveButton('point-mode');
}

let map: google.maps.Map;
let draw: TerraDraw;
let currentMode: string = 'static';
let history: any[] = [];
let redoHistory: any[] = [];
let selectedFeatureId: string | null = null;
let isRestoring = false;
let resizingEnabled = false;
let debounceTimeout: number | undefined;

const loader = new Loader({
    apiKey: "AIzaSyA6myHzS10YXdcazAFalmXvDkrYCp5cLc8",
    version: "weekly",
    libraries: ["maps", "drawing", "marker"]
});

loader.load().then(async () => {
    try {
        const { Map } = await google.maps.importLibrary("maps") as google.maps.MapsLibrary;
        const { LatLngBounds } = await google.maps.importLibrary("core") as google.maps.CoreLibrary;
        const { Data } = await google.maps.importLibrary("maps") as google.maps.MapsLibrary;

        const savedCenter = localStorage.getItem('mapCenter');
        let center = { lat: -11.128796, lng: -77.612731 };
        if (savedCenter) {
            try {
                center = JSON.parse(savedCenter);
            } catch (e) {
                console.error('Error parsing saved center:', e);
            }
        }

        const mapOptions: google.maps.MapOptions = {
            center: center,
            zoom: 18,
            mapId: 'c306b3c6dd3ed8d9', // raster '6a17c323f461e521',
            mapTypeId: 'hybrid',
            zoomControl: false,
            
            mapTypeControl: true,
            clickableIcons: false,
            streetViewControl: false,
            fullscreenControl: false,
        };

        const mapDiv = document.getElementById("map") as HTMLElement;
        map = new Map(mapDiv, mapOptions);

        map.addListener("click", () => {
            if (draw) {
                console.log("Current draw mode on map click:", draw.getMode());
            }
        });

        map.addListener("projection_changed", () => {

            // [START maps_drawing_terradraw_modes]

            draw = new TerraDraw({
                adapter: new TerraDrawGoogleMapsAdapter({ map, lib: google.maps, coordinatePrecision: 9 }),
                modes: [
                    new TerraDrawSelectMode({
                        flags: {
                            polygon: {
                                feature: {
                                    draggable: true,
                                    rotateable: true,
                                    coordinates: {
                                        midpoints: true,
                                        draggable: true,
                                        deletable: true,
                                    },
                                },
                            },
                            linestring: {
                                feature: {
                                    draggable: true,
                                    rotateable: true,
                                    coordinates: {
                                        midpoints: true,
                                        draggable: true,
                                        deletable: true,
                                    },
                                },
                            },
                            point: {
                                feature: {
                                    draggable: true,
                                    rotateable: true,
                                },
                            },
                            rectangle: {
                                feature: {
                                    draggable: true,
                                    rotateable: true,
                                    coordinates: {
                                        midpoints: true,
                                        draggable: true,
                                        deletable: true,
                                    },
                                },
                            },
                            circle: {
                                feature: {
                                    draggable: true,
                                    rotateable: true,
                                    coordinates: {
                                        midpoints: true,
                                        draggable: true,
                                        deletable: true,
                                    },
                                },
                            },
                            freehand: {
                                feature: {
                                    draggable: true,
                                    rotateable: true,
                                    coordinates: {
                                        midpoints: true,
                                        draggable: true,
                                        deletable: true,
                                    },
                                },
                            },
                        },
                    }),

                    new TerraDrawPointMode({
                        editable: true,
                        styles: ((feature: any) => ({ pointColor: feature.properties?.pointColor || getRandomColor() })) as any,
                    }),
                    new TerraDrawLineStringMode({
                        editable: true,
                        styles: ((feature: any) => ({ lineStringColor: feature.properties?.lineStringColor || getRandomColor() })) as any,
                    }),
                    new TerraDrawPolygonMode({
                        editable: true,
                        styles: ((feature: any) => ({
                            fillColor: '#ff0000',
                            outlineColor: '#000000',
                        })) as any,
                    }),
                    new TerraDrawRectangleMode({
                        styles: ((feature: any) => ({
                            fillColor: feature.properties?.fillColor || getRandomColor(),
                            outlineColor: feature.properties?.outlineColor || getRandomColor(),
                        })) as any,
                    }),
                    new TerraDrawCircleMode({
                        styles: ((feature: any) => ({
                            fillColor: feature.properties?.fillColor || getRandomColor(),
                            outlineColor: feature.properties?.outlineColor || getRandomColor(),
                        })) as any,
                    }),
                    new TerraDrawFreehandMode({
                        styles: ((feature: any) => ({
                            fillColor: feature.properties?.fillColor || getRandomColor(),
                            outlineColor: feature.properties?.outlineColor || getRandomColor(),
                        })) as any,
                    }),
                ],
            });

            draw.start();


            draw.on('ready', async () => {
                console.log("TerraDraw is ready!");
                initUI();
                setupModeButtons();
                draw.setMode('point');
                currentMode = 'point';
                setActiveButton('point-mode');

                // Load saved features from backend or localStorage as fallback
                try {
                    const features = await loadSharedFeatures();
                    if (features.length > 0) {
                        console.log("Loading saved features from backend:", features);
                        features.forEach((f: any) => {
                            f.styles = f.properties;
                        });
                        draw.addFeatures(features);
                    } else {
                        console.log("No features from backend, checking localStorage");
                        const savedFeatures = localStorage.getItem('terraDrawFeatures');
                        if (savedFeatures) {
                            console.log("Loading saved features from localStorage");
                            try {
                                const features = JSON.parse(savedFeatures);
                                features.forEach((f: any) => {
                                    f.styles = f.properties;
                                });
                                console.log("Parsed features:", features);
                                draw.addFeatures(features);
                            } catch (e) {
                                console.error('Error loading saved features from localStorage:', e);
                            }
                        }
                    }
                } catch (error) {
                    console.error('Error loading features:', error);
                    // Fallback to localStorage if backend fails
                    const savedFeatures = localStorage.getItem('terraDrawFeatures');
                    if (savedFeatures) {
                        console.log("Loading saved features from localStorage as fallback");
                        try {
                            const features = JSON.parse(savedFeatures);
                            features.forEach((f: any) => {
                                f.styles = f.properties;
                            });
                            console.log("Parsed features:", features);
                            draw.addFeatures(features);
                        } catch (e) {
                            console.error('Error loading saved features from localStorage:', e);
                        }
                    }
                }

                // Populate coordinate inputs
                const latInput = document.getElementById('lat-input') as HTMLInputElement;
                const lngInput = document.getElementById('lng-input') as HTMLInputElement;
                if (latInput && lngInput) {
                    latInput.value = center.lat.toString();
                    lngInput.value = center.lng.toString();
                }
                
                draw.on("select", (id) => {
                    console.log(`Feature selected: ${id}\nLast Feature selected: ${selectedFeatureId}`);
                    if (selectedFeatureId && selectedFeatureId !== id) {
                        // draw.deselectFeature(selectedFeatureId);
                    }
                    selectedFeatureId = id as string;
                    console.log("Selected feature ID:", selectedFeatureId);
                    // Populate color inputs with feature's colors if available
                    const features = draw.getSnapshot();
                    const selectedFeature = features.find(f => f.id === selectedFeatureId);
                    console.log("Selected feature properties:", selectedFeature);
                    if (selectedFeature && selectedFeature.properties) {
                        const fillColorInput = document.getElementById('fill-color-input') as HTMLInputElement;
                        const strokeColorInput = document.getElementById('stroke-color-input') as HTMLInputElement;
                        if (fillColorInput && strokeColorInput) {
                            fillColorInput.value = (selectedFeature.properties.fillColor as string) || '#3498DB';
                            strokeColorInput.value = (selectedFeature.properties.outlineColor as string) || '#3498DB';
                        }
                    }
                });

                draw.on("deselect", () => {
                    console.log("Feature deselected");
                    // selectedFeatureId = null;
                });

                history.push(processSnapshotForUndo(draw.getSnapshot())); // Push initial empty state

                draw.on("change", (ids, type) => {
                    if (isRestoring) {
                        return;
                    }

                    if (debounceTimeout) {
                        clearTimeout(debounceTimeout);
                    }

                    debounceTimeout = window.setTimeout(async () => {
                        const snapshot = draw.getSnapshot();
                        const processedSnapshot = processSnapshotForUndo(snapshot);
                        const filteredSnapshot = processedSnapshot.filter(
                            (f) => !f.properties.midPoint && !f.properties.selectionPoint
                        );
                        history.push(filteredSnapshot);
                        redoHistory = [];
                        // Save to localStorage
                        localStorage.setItem('terraDrawFeatures', JSON.stringify(filteredSnapshot));
                        // Save to backend
                        await saveSharedFeatures(filteredSnapshot);
                    }, 200);
                });

                // [END maps_drawing_terradraw_modes]
                const convertGeojsonToSvg = function geojsonToSvg(geojson, width = 800, height = 600) {
                    let svg = `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">`;

                    // Simple bounding box calculation (replace with proper projection if needed)
                    let coords: [number, number][] = [];
                    geojson.features.forEach(feature => {
                        if (feature.geometry.type === 'Polygon') {
                            feature.geometry.coordinates[0].forEach(coord => coords.push(coord as [number, number]));
                        }
                    });
                    const lons = coords.map(c => c[0]);
                    const lats = coords.map(c => c[1]);
                    const minLon = Math.min(...lons), maxLon = Math.max(...lons);
                    const minLat = Math.min(...lats), maxLat = Math.max(...lats);

                    // Scale function
                    const scaleX = (lon) => ((lon - minLon) / (maxLon - minLon)) * width;
                    const scaleY = (lat) => height - ((lat - minLat) / (maxLat - minLat)) * height; // Flip Y for SVG

                    geojson.features.forEach(feature => {
                        if (feature.geometry.type === 'Polygon') {
                            const pathData = feature.geometry.coordinates[0]
                                .map(coord => `${scaleX(coord[0])},${scaleY(coord[1])}`)
                                .join(' L ') + ' Z';
                            svg += `<path d="M ${pathData}" fill="none" stroke="black" stroke-width="1"/>`;
                        }
                        // Add support for other geometry types (e.g., Point as circle) if needed
                    });

                    svg += '</svg>';
                    return svg;
                }
                const exportButton = document.getElementById('export-button');
                if (exportButton) {
                    exportButton.onclick = () => {
                        const features = draw.getSnapshot();
                        const geojson = {
                            type: "FeatureCollection",
                            features: features,
                        };
                        console.log("Exporting GeoJSON:", geojson);
                        const svgString = convertGeojsonToSvg(geojson);
                        const blob = new Blob([svgString], { type: "image/svg+xml" });
                        const url = URL.createObjectURL(blob);
                        const link = document.createElement("a");
                        link.href = url;
                        link.download = "drawing.svg";
                        link.click();
                        URL.revokeObjectURL(url);
                    };
                }

                const uploadButton = document.getElementById('upload-button');
                const uploadInput = document.getElementById('upload-input') as HTMLInputElement;

                if (uploadButton && uploadInput) {
                    uploadButton.onclick = () => {
                        uploadInput.click();
                    };

                    uploadInput.onchange = (event) => {
                        const file = (event.target as HTMLInputElement).files?.[0];
                        if (file) {
                            const reader = new FileReader();
                            reader.onload = (e) => {
                                try {
                                    const geojson = JSON.parse(e.target?.result as string);
                                    if (geojson.type === "FeatureCollection") {
                                        draw.addFeatures(geojson.features);
                                    } else {
                                        alert("Invalid GeoJSON file: must be a FeatureCollection.");
                                    }
                                } catch (error) {
                                    alert("Error parsing GeoJSON file.");
                                }
                            };
                            reader.readAsText(file);
                        }
                    };
                }

                const resizeButton = document.getElementById('resize-button');
                if (resizeButton) {
                    resizeButton.onclick = () => {
                        resizingEnabled = !resizingEnabled;
                        resizeButton.classList.toggle('active', resizingEnabled);

                        const flags = {
                            polygon: { feature: { draggable: true, coordinates: { resizable: resizingEnabled ? 'center' : undefined, draggable: !resizingEnabled } } },
                            linestring: { feature: { draggable: true, coordinates: { resizable: resizingEnabled ? 'center' : undefined, draggable: !resizingEnabled } } },
                            rectangle: { feature: { draggable: true, coordinates: { resizable: resizingEnabled ? 'center' : undefined, draggable: !resizingEnabled } } },
                            circle: { feature: { draggable: true, coordinates: { resizable: resizingEnabled ? 'center' : undefined, draggable: !resizingEnabled } } },
                            freehand: { feature: { draggable: true, coordinates: { resizable: resizingEnabled ? 'center' : undefined, draggable: !resizingEnabled } } },
                        };

                        console.log("Updating flags:", flags);
                        draw.updateModeOptions('select', { flags });
                    };
                }

                const deleteSelectedButton = document.getElementById('delete-selected-button');
                if (deleteSelectedButton) {
                    deleteSelectedButton.onclick = () => {
                        if (selectedFeatureId) {
                            draw.removeFeatures([selectedFeatureId]);
                        } else {
                            const features = draw.getSnapshot();
                            if (features.length > 0) {
                                const lastFeature = features[features.length - 1];
                                if (lastFeature.id) {
                                    draw.removeFeatures([lastFeature.id]);
                                }
                            }
                        }
                    };
                }

                const undoButton = document.getElementById('undo-button');
                if (undoButton) {
                    undoButton.onclick = () => {
                        if (history.length > 1) {
                            redoHistory.push(history.pop());
                            const snapshotToRestore = history[history.length - 1];
                            console.log("Restoring snapshot (undo):", snapshotToRestore);
                            isRestoring = true;
                            draw.clear();
                            draw.addFeatures(snapshotToRestore);
                            setTimeout(() => { isRestoring = false; }, 0);
                        }
                    };
                }

                const redoButton = document.getElementById('redo-button');
                if (redoButton) {
                    redoButton.onclick = () => {
                        if (redoHistory.length > 0) {
                            const snapshot = redoHistory.pop();
                            console.log("Restoring snapshot (redo):", snapshot);
                            history.push(snapshot);
                            isRestoring = true;
                            draw.clear();
                            draw.addFeatures(snapshot);
                            setTimeout(() => { isRestoring = false; }, 0);
                        }
                    };
                }

                const locationButton = document.getElementById('location-button');
                if (locationButton) {
                    locationButton.onclick = () => {
                        if (navigator.geolocation) {
                            navigator.geolocation.getCurrentPosition((position) => {
                                const latLng = new google.maps.LatLng(position.coords.latitude, position.coords.longitude);
                                map.setCenter(latLng);
                                map.setZoom(15);
                            }, (error) => {
                                console.error('Error getting location:', error);
                                alert('Unable to retrieve your location.');
                            });
                        } else {
                            alert('Geolocation is not supported by this browser.');
                        }
                    };
                }

                const setCenterButton = document.getElementById('set-center-button');
                if (setCenterButton) {
                    setCenterButton.onclick = () => {
                        const latInput = document.getElementById('lat-input') as HTMLInputElement;
                        const lngInput = document.getElementById('lng-input') as HTMLInputElement;
                        if (latInput && lngInput) {
                            const lat = parseFloat(latInput.value);
                            const lng = parseFloat(lngInput.value);
                            if (!isNaN(lat) && !isNaN(lng)) {
                                const center = { lat, lng };
                                map.setCenter(center);
                                localStorage.setItem('mapCenter', JSON.stringify(center));
                            } else {
                                alert('Please enter valid coordinates.');
                            }
                        }
                    };
                }

                const applyColorsButton = document.getElementById('apply-colors-button');
                if (applyColorsButton) {
                    applyColorsButton.onclick = () => {
                        const fillColorInput = document.getElementById('fill-color-input') as HTMLInputElement;
                        const strokeColorInput = document.getElementById('stroke-color-input') as HTMLInputElement;
                        if (fillColorInput && strokeColorInput) {
                            const fillColor = fillColorInput.value;
                            const strokeColor = strokeColorInput.value;
                            if (selectedFeatureId) {
                                console.log(`Applying colors to selected feature ${selectedFeatureId}: fill ${fillColor}, stroke ${strokeColor}`);
                                // Update selected feature by re-adding with new properties
                                const features = draw.getSnapshot();
                                const selectedFeature = features.find(f => f.id === selectedFeatureId);
                                if (selectedFeature) {
                                    selectedFeature.properties = selectedFeature.properties || {};
                                    selectedFeature.properties.fillColor = fillColor;
                                    selectedFeature.properties.outlineColor = strokeColor;
                                    draw.removeFeatures([selectedFeatureId]);
                                    draw.addFeatures([selectedFeature]);
                                    // Force map refresh to update visual styling
                                    const currentCenter = map.getCenter();
                                    const currentZoom = map.getZoom();
                                    map.setCenter(currentCenter!);
                                    map.setZoom(currentZoom!);
                                    // Note: This is a workaround; ideally, TerraDraw should support dynamic styling.
                                }
                            } else {
                                console.log("No feature selected to apply colors.");
                                // Update styles for new drawings
                                draw.updateModeOptions('polygon', {
                                    styles: {
                                        fillColor: fillColor,
                                        outlineColor: strokeColor,
                                    }
                                });
                                draw.updateModeOptions('rectangle', {
                                    styles: {
                                        fillColor: fillColor,
                                        outlineColor: strokeColor,
                                    }
                                });
                                draw.updateModeOptions('circle', {
                                    styles: {
                                        fillColor: fillColor,
                                        outlineColor: strokeColor,
                                    }
                                });
                                draw.updateModeOptions('freehand', {
                                    styles: {
                                        fillColor: fillColor,
                                        outlineColor: strokeColor,
                                    }
                                });
                            }
                        }
                    };
                }
            });

            function rotateFeature(feature, angle) {
                const newFeature = JSON.parse(JSON.stringify(feature));
                const coordinates = newFeature.geometry.coordinates;
                const center = getCenter(coordinates);

                const rotatedCoordinates = coordinates.map(ring => {
                    return ring.map(point => {
                        const x = point[0] - center[0];
                        const y = point[1] - center[1];
                        const newX = x * Math.cos(angle * Math.PI / 180) - y * Math.sin(angle * Math.PI / 180);
                        const newY = x * Math.sin(angle * Math.PI / 180) + y * Math.cos(angle * Math.PI / 180);
                        return [newX + center[0], newY + center[1]];
                    });
                });

                newFeature.geometry.coordinates = rotatedCoordinates;
                return newFeature;
            }

            function getCenter(coordinates) {
                let x = 0;
                let y = 0;
                let count = 0;
                coordinates.forEach(ring => {
                    ring.forEach(point => {
                        x += point[0];
                        y += point[1];
                        count++;
                    });
                });
                return [x / count, y / count];
            }

            document.addEventListener('keydown', (event) => {
                if (event.key === 'r' && selectedFeatureId) {
                    const features = draw.getSnapshot();
                    const selectedFeature = features.find(f => f.id === selectedFeatureId);

                    if (selectedFeature) {
                        const newFeature = rotateFeature(selectedFeature, 15);
                        draw.addFeatures([newFeature]);
                    }
                }
            });
        });

    } catch (e) {
        console.error("Error loading Google Maps API:", e);
    }
}).catch(e => {
    console.error("Error loading Google Maps API:", e);
});

// [END maps_map_drawing_terradraw]
