window.applyImageFrame = (image, frame = {}) => {
  image.style.scale = frame.scale === undefined ? '' : String(frame.scale / 100);
  image.style.objectFit = frame.fit || '';
  image.style.objectPosition = frame.x === undefined && frame.y === undefined
    ? '' : (frame.x ?? 50) + '% ' + (frame.y ?? 50) + '%';
};
