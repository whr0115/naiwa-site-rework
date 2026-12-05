"use strict";
(() => {
  var __defProp = Object.defineProperty;
  var __defNormalProp = (obj, key, value2) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value: value2 }) : obj[key] = value2;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __publicField = (obj, key, value2) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value2);

  // node_modules/engine.io-parser/build/esm/commons.js
  var PACKET_TYPES = /* @__PURE__ */ Object.create(null);
  PACKET_TYPES["open"] = "0";
  PACKET_TYPES["close"] = "1";
  PACKET_TYPES["ping"] = "2";
  PACKET_TYPES["pong"] = "3";
  PACKET_TYPES["message"] = "4";
  PACKET_TYPES["upgrade"] = "5";
  PACKET_TYPES["noop"] = "6";
  var PACKET_TYPES_REVERSE = /* @__PURE__ */ Object.create(null);
  Object.keys(PACKET_TYPES).forEach((key) => {
    PACKET_TYPES_REVERSE[PACKET_TYPES[key]] = key;
  });
  var ERROR_PACKET = { type: "error", data: "parser error" };

  // node_modules/engine.io-parser/build/esm/encodePacket.browser.js
  var withNativeBlob = typeof Blob === "function" || typeof Blob !== "undefined" && Object.prototype.toString.call(Blob) === "[object BlobConstructor]";
  var withNativeArrayBuffer = typeof ArrayBuffer === "function";
  var isView = (obj) => {
    return typeof ArrayBuffer.isView === "function" ? ArrayBuffer.isView(obj) : obj && obj.buffer instanceof ArrayBuffer;
  };
  var encodePacket = ({ type, data }, supportsBinary, callback) => {
    if (withNativeBlob && data instanceof Blob) {
      if (supportsBinary) {
        return callback(data);
      } else {
        return encodeBlobAsBase64(data, callback);
      }
    } else if (withNativeArrayBuffer && (data instanceof ArrayBuffer || isView(data))) {
      if (supportsBinary) {
        return callback(data);
      } else {
        return encodeBlobAsBase64(new Blob([data]), callback);
      }
    }
    return callback(PACKET_TYPES[type] + (data || ""));
  };
  var encodeBlobAsBase64 = (data, callback) => {
    const fileReader = new FileReader();
    fileReader.onload = function() {
      const content = fileReader.result.split(",")[1];
      callback("b" + (content || ""));
    };
    return fileReader.readAsDataURL(data);
  };
  function toArray(data) {
    if (data instanceof Uint8Array) {
      return data;
    } else if (data instanceof ArrayBuffer) {
      return new Uint8Array(data);
    } else {
      return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    }
  }
  var TEXT_ENCODER;
  function encodePacketToBinary(packet, callback) {
    if (withNativeBlob && packet.data instanceof Blob) {
      return packet.data.arrayBuffer().then(toArray).then(callback);
    } else if (withNativeArrayBuffer && (packet.data instanceof ArrayBuffer || isView(packet.data))) {
      return callback(toArray(packet.data));
    }
    encodePacket(packet, false, (encoded) => {
      if (!TEXT_ENCODER) {
        TEXT_ENCODER = new TextEncoder();
      }
      callback(TEXT_ENCODER.encode(encoded));
    });
  }

  // node_modules/engine.io-parser/build/esm/contrib/base64-arraybuffer.js
  var chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  var lookup = typeof Uint8Array === "undefined" ? [] : new Uint8Array(256);
  for (let i = 0; i < chars.length; i++) {
    lookup[chars.charCodeAt(i)] = i;
  }
  var decode = (base64) => {
    let bufferLength = base64.length * 0.75, len = base64.length, i, p = 0, encoded1, encoded2, encoded3, encoded4;
    if (base64[base64.length - 1] === "=") {
      bufferLength--;
      if (base64[base64.length - 2] === "=") {
        bufferLength--;
      }
    }
    const arraybuffer = new ArrayBuffer(bufferLength), bytes = new Uint8Array(arraybuffer);
    for (i = 0; i < len; i += 4) {
      encoded1 = lookup[base64.charCodeAt(i)];
      encoded2 = lookup[base64.charCodeAt(i + 1)];
      encoded3 = lookup[base64.charCodeAt(i + 2)];
      encoded4 = lookup[base64.charCodeAt(i + 3)];
      bytes[p++] = encoded1 << 2 | encoded2 >> 4;
      bytes[p++] = (encoded2 & 15) << 4 | encoded3 >> 2;
      bytes[p++] = (encoded3 & 3) << 6 | encoded4 & 63;
    }
    return arraybuffer;
  };

  // node_modules/engine.io-parser/build/esm/decodePacket.browser.js
  var withNativeArrayBuffer2 = typeof ArrayBuffer === "function";
  var decodePacket = (encodedPacket, binaryType) => {
    if (typeof encodedPacket !== "string") {
      return {
        type: "message",
        data: mapBinary(encodedPacket, binaryType)
      };
    }
    const type = encodedPacket.charAt(0);
    if (type === "b") {
      return {
        type: "message",
        data: decodeBase64Packet(encodedPacket.substring(1), binaryType)
      };
    }
    const packetType = PACKET_TYPES_REVERSE[type];
    if (!packetType) {
      return ERROR_PACKET;
    }
    return encodedPacket.length > 1 ? {
      type: PACKET_TYPES_REVERSE[type],
      data: encodedPacket.substring(1)
    } : {
      type: PACKET_TYPES_REVERSE[type]
    };
  };
  var decodeBase64Packet = (data, binaryType) => {
    if (withNativeArrayBuffer2) {
      const decoded = decode(data);
      return mapBinary(decoded, binaryType);
    } else {
      return { base64: true, data };
    }
  };
  var mapBinary = (data, binaryType) => {
    switch (binaryType) {
      case "blob":
        if (data instanceof Blob) {
          return data;
        } else {
          return new Blob([data]);
        }
      case "arraybuffer":
      default:
        if (data instanceof ArrayBuffer) {
          return data;
        } else {
          return data.buffer;
        }
    }
  };

  // node_modules/engine.io-parser/build/esm/index.js
  var SEPARATOR = String.fromCharCode(30);
  var encodePayload = (packets, callback) => {
    const length = packets.length;
    const encodedPackets = new Array(length);
    let count = 0;
    packets.forEach((packet, i) => {
      encodePacket(packet, false, (encodedPacket) => {
        encodedPackets[i] = encodedPacket;
        if (++count === length) {
          callback(encodedPackets.join(SEPARATOR));
        }
      });
    });
  };
  var decodePayload = (encodedPayload, binaryType) => {
    const encodedPackets = encodedPayload.split(SEPARATOR);
    const packets = [];
    for (let i = 0; i < encodedPackets.length; i++) {
      const decodedPacket = decodePacket(encodedPackets[i], binaryType);
      packets.push(decodedPacket);
      if (decodedPacket.type === "error") {
        break;
      }
    }
    return packets;
  };
  function createPacketEncoderStream() {
    return new TransformStream({
      transform(packet, controller) {
        encodePacketToBinary(packet, (encodedPacket) => {
          const payloadLength = encodedPacket.length;
          let header;
          if (payloadLength < 126) {
            header = new Uint8Array(1);
            new DataView(header.buffer).setUint8(0, payloadLength);
          } else if (payloadLength < 65536) {
            header = new Uint8Array(3);
            const view = new DataView(header.buffer);
            view.setUint8(0, 126);
            view.setUint16(1, payloadLength);
          } else {
            header = new Uint8Array(9);
            const view = new DataView(header.buffer);
            view.setUint8(0, 127);
            view.setBigUint64(1, BigInt(payloadLength));
          }
          if (packet.data && typeof packet.data !== "string") {
            header[0] |= 128;
          }
          controller.enqueue(header);
          controller.enqueue(encodedPacket);
        });
      }
    });
  }
  var TEXT_DECODER;
  function totalLength(chunks) {
    return chunks.reduce((acc, chunk) => acc + chunk.length, 0);
  }
  function concatChunks(chunks, size) {
    if (chunks[0].length === size) {
      return chunks.shift();
    }
    const buffer = new Uint8Array(size);
    let j = 0;
    for (let i = 0; i < size; i++) {
      buffer[i] = chunks[0][j++];
      if (j === chunks[0].length) {
        chunks.shift();
        j = 0;
      }
    }
    if (chunks.length && j < chunks[0].length) {
      chunks[0] = chunks[0].slice(j);
    }
    return buffer;
  }
  function createPacketDecoderStream(maxPayload, binaryType) {
    if (!TEXT_DECODER) {
      TEXT_DECODER = new TextDecoder();
    }
    const chunks = [];
    let state = 0;
    let expectedLength = -1;
    let isBinary2 = false;
    return new TransformStream({
      transform(chunk, controller) {
        chunks.push(chunk);
        while (true) {
          if (state === 0) {
            if (totalLength(chunks) < 1) {
              break;
            }
            const header = concatChunks(chunks, 1);
            isBinary2 = (header[0] & 128) === 128;
            expectedLength = header[0] & 127;
            if (expectedLength < 126) {
              state = 3;
            } else if (expectedLength === 126) {
              state = 1;
            } else {
              state = 2;
            }
          } else if (state === 1) {
            if (totalLength(chunks) < 2) {
              break;
            }
            const headerArray = concatChunks(chunks, 2);
            expectedLength = new DataView(headerArray.buffer, headerArray.byteOffset, headerArray.length).getUint16(0);
            state = 3;
          } else if (state === 2) {
            if (totalLength(chunks) < 8) {
              break;
            }
            const headerArray = concatChunks(chunks, 8);
            const view = new DataView(headerArray.buffer, headerArray.byteOffset, headerArray.length);
            const n = view.getUint32(0);
            if (n > Math.pow(2, 53 - 32) - 1) {
              controller.enqueue(ERROR_PACKET);
              break;
            }
            expectedLength = n * Math.pow(2, 32) + view.getUint32(4);
            state = 3;
          } else {
            if (totalLength(chunks) < expectedLength) {
              break;
            }
            const data = concatChunks(chunks, expectedLength);
            controller.enqueue(decodePacket(isBinary2 ? data : TEXT_DECODER.decode(data), binaryType));
            state = 0;
          }
          if (expectedLength === 0 || expectedLength > maxPayload) {
            controller.enqueue(ERROR_PACKET);
            break;
          }
        }
      }
    });
  }
  var protocol = 4;

  // node_modules/@socket.io/component-emitter/lib/esm/index.js
  function Emitter(obj) {
    if (obj) return mixin(obj);
  }
  function mixin(obj) {
    for (var key in Emitter.prototype) {
      obj[key] = Emitter.prototype[key];
    }
    return obj;
  }
  Emitter.prototype.on = Emitter.prototype.addEventListener = function(event, fn) {
    this._callbacks = this._callbacks || {};
    (this._callbacks["$" + event] = this._callbacks["$" + event] || []).push(fn);
    return this;
  };
  Emitter.prototype.once = function(event, fn) {
    function on2() {
      this.off(event, on2);
      fn.apply(this, arguments);
    }
    on2.fn = fn;
    this.on(event, on2);
    return this;
  };
  Emitter.prototype.off = Emitter.prototype.removeListener = Emitter.prototype.removeAllListeners = Emitter.prototype.removeEventListener = function(event, fn) {
    this._callbacks = this._callbacks || {};
    if (0 == arguments.length) {
      this._callbacks = {};
      return this;
    }
    var callbacks = this._callbacks["$" + event];
    if (!callbacks) return this;
    if (1 == arguments.length) {
      delete this._callbacks["$" + event];
      return this;
    }
    var cb;
    for (var i = 0; i < callbacks.length; i++) {
      cb = callbacks[i];
      if (cb === fn || cb.fn === fn) {
        callbacks.splice(i, 1);
        break;
      }
    }
    if (callbacks.length === 0) {
      delete this._callbacks["$" + event];
    }
    return this;
  };
  Emitter.prototype.emit = function(event) {
    this._callbacks = this._callbacks || {};
    var args = new Array(arguments.length - 1), callbacks = this._callbacks["$" + event];
    for (var i = 1; i < arguments.length; i++) {
      args[i - 1] = arguments[i];
    }
    if (callbacks) {
      callbacks = callbacks.slice(0);
      for (var i = 0, len = callbacks.length; i < len; ++i) {
        callbacks[i].apply(this, args);
      }
    }
    return this;
  };
  Emitter.prototype.emitReserved = Emitter.prototype.emit;
  Emitter.prototype.listeners = function(event) {
    this._callbacks = this._callbacks || {};
    return this._callbacks["$" + event] || [];
  };
  Emitter.prototype.hasListeners = function(event) {
    return !!this.listeners(event).length;
  };

  // node_modules/engine.io-client/build/esm/globals.js
  var nextTick = (() => {
    const isPromiseAvailable = typeof Promise === "function" && typeof Promise.resolve === "function";
    if (isPromiseAvailable) {
      return (cb) => Promise.resolve().then(cb);
    } else {
      return (cb, setTimeoutFn) => setTimeoutFn(cb, 0);
    }
  })();
  var globalThisShim = (() => {
    if (typeof self !== "undefined") {
      return self;
    } else if (typeof window !== "undefined") {
      return window;
    } else {
      return Function("return this")();
    }
  })();
  var defaultBinaryType = "arraybuffer";
  function createCookieJar() {
  }

  // node_modules/engine.io-client/build/esm/util.js
  function pick(obj, ...attr) {
    return attr.reduce((acc, k) => {
      if (obj.hasOwnProperty(k)) {
        acc[k] = obj[k];
      }
      return acc;
    }, {});
  }
  var NATIVE_SET_TIMEOUT = globalThisShim.setTimeout;
  var NATIVE_CLEAR_TIMEOUT = globalThisShim.clearTimeout;
  function installTimerFunctions(obj, opts) {
    if (opts.useNativeTimers) {
      obj.setTimeoutFn = NATIVE_SET_TIMEOUT.bind(globalThisShim);
      obj.clearTimeoutFn = NATIVE_CLEAR_TIMEOUT.bind(globalThisShim);
    } else {
      obj.setTimeoutFn = globalThisShim.setTimeout.bind(globalThisShim);
      obj.clearTimeoutFn = globalThisShim.clearTimeout.bind(globalThisShim);
    }
  }
  var BASE64_OVERHEAD = 1.33;
  function byteLength(obj) {
    if (typeof obj === "string") {
      return utf8Length(obj);
    }
    return Math.ceil((obj.byteLength || obj.size) * BASE64_OVERHEAD);
  }
  function utf8Length(str) {
    let c = 0, length = 0;
    for (let i = 0, l = str.length; i < l; i++) {
      c = str.charCodeAt(i);
      if (c < 128) {
        length += 1;
      } else if (c < 2048) {
        length += 2;
      } else if (c < 55296 || c >= 57344) {
        length += 3;
      } else {
        i++;
        length += 4;
      }
    }
    return length;
  }
  function randomString() {
    return Date.now().toString(36).substring(3) + Math.random().toString(36).substring(2, 5);
  }

  // node_modules/engine.io-client/build/esm/contrib/parseqs.js
  function encode(obj) {
    let str = "";
    for (let i in obj) {
      if (obj.hasOwnProperty(i)) {
        if (str.length)
          str += "&";
        str += encodeURIComponent(i) + "=" + encodeURIComponent(obj[i]);
      }
    }
    return str;
  }
  function decode2(qs) {
    let qry = {};
    let pairs = qs.split("&");
    for (let i = 0, l = pairs.length; i < l; i++) {
      let pair = pairs[i].split("=");
      qry[decodeURIComponent(pair[0])] = decodeURIComponent(pair.slice(1).join("="));
    }
    return qry;
  }

  // node_modules/engine.io-client/build/esm/transport.js
  var TransportError = class extends Error {
    constructor(reason, description, context) {
      super(reason);
      this.description = description;
      this.context = context;
      this.type = "TransportError";
    }
  };
  var Transport = class extends Emitter {
    /**
     * Transport abstract constructor.
     *
     * @param {Object} opts - options
     * @protected
     */
    constructor(opts) {
      super();
      this.writable = false;
      installTimerFunctions(this, opts);
      this.opts = opts;
      this.query = opts.query;
      this.socket = opts.socket;
      this.supportsBinary = !opts.forceBase64;
    }
    /**
     * Emits an error.
     *
     * @param {String} reason
     * @param description
     * @param context - the error context
     * @return {Transport} for chaining
     * @protected
     */
    onError(reason, description, context) {
      super.emitReserved("error", new TransportError(reason, description, context));
      return this;
    }
    /**
     * Opens the transport.
     */
    open() {
      this.readyState = "opening";
      this.doOpen();
      return this;
    }
    /**
     * Closes the transport.
     */
    close() {
      if (this.readyState === "opening" || this.readyState === "open") {
        this.doClose();
        this.onClose();
      }
      return this;
    }
    /**
     * Sends multiple packets.
     *
     * @param {Array} packets
     */
    send(packets) {
      if (this.readyState === "open") {
        this.write(packets);
      } else {
      }
    }
    /**
     * Called upon open
     *
     * @protected
     */
    onOpen() {
      this.readyState = "open";
      this.writable = true;
      super.emitReserved("open");
    }
    /**
     * Called with data.
     *
     * @param {String} data
     * @protected
     */
    onData(data) {
      const packet = decodePacket(data, this.socket.binaryType);
      this.onPacket(packet);
    }
    /**
     * Called with a decoded packet.
     *
     * @protected
     */
    onPacket(packet) {
      super.emitReserved("packet", packet);
    }
    /**
     * Called upon close.
     *
     * @protected
     */
    onClose(details) {
      this.readyState = "closed";
      super.emitReserved("close", details);
    }
    /**
     * Pauses the transport, in order not to lose packets during an upgrade.
     *
     * @param onPause
     */
    pause(onPause) {
    }
    createUri(schema, query = {}) {
      return schema + "://" + this._hostname() + this._port() + this.opts.path + this._query(query);
    }
    _hostname() {
      const hostname = this.opts.hostname;
      return hostname.indexOf(":") === -1 ? hostname : "[" + hostname + "]";
    }
    _port() {
      if (this.opts.port && (this.opts.secure && Number(this.opts.port) !== 443 || !this.opts.secure && Number(this.opts.port) !== 80)) {
        return ":" + this.opts.port;
      } else {
        return "";
      }
    }
    _query(query) {
      const encodedQuery = encode(query);
      return encodedQuery.length ? "?" + encodedQuery : "";
    }
  };

  // node_modules/engine.io-client/build/esm/transports/polling.js
  var Polling = class extends Transport {
    constructor() {
      super(...arguments);
      this._polling = false;
    }
    get name() {
      return "polling";
    }
    /**
     * Opens the socket (triggers polling). We write a PING message to determine
     * when the transport is open.
     *
     * @protected
     */
    doOpen() {
      this._poll();
    }
    /**
     * Pauses polling.
     *
     * @param {Function} onPause - callback upon buffers are flushed and transport is paused
     * @package
     */
    pause(onPause) {
      this.readyState = "pausing";
      const pause = () => {
        this.readyState = "paused";
        onPause();
      };
      if (this._polling || !this.writable) {
        let total = 0;
        if (this._polling) {
          total++;
          this.once("pollComplete", function() {
            --total || pause();
          });
        }
        if (!this.writable) {
          total++;
          this.once("drain", function() {
            --total || pause();
          });
        }
      } else {
        pause();
      }
    }
    /**
     * Starts polling cycle.
     *
     * @private
     */
    _poll() {
      this._polling = true;
      this.doPoll();
      this.emitReserved("poll");
    }
    /**
     * Overloads onData to detect payloads.
     *
     * @protected
     */
    onData(data) {
      const callback = (packet) => {
        if ("opening" === this.readyState && packet.type === "open") {
          this.onOpen();
        }
        if ("close" === packet.type) {
          this.onClose({ description: "transport closed by the server" });
          return false;
        }
        this.onPacket(packet);
      };
      decodePayload(data, this.socket.binaryType).forEach(callback);
      if ("closed" !== this.readyState) {
        this._polling = false;
        this.emitReserved("pollComplete");
        if ("open" === this.readyState) {
          this._poll();
        } else {
        }
      }
    }
    /**
     * For polling, send a close packet.
     *
     * @protected
     */
    doClose() {
      const close = () => {
        this.write([{ type: "close" }]);
      };
      if ("open" === this.readyState) {
        close();
      } else {
        this.once("open", close);
      }
    }
    /**
     * Writes a packets payload.
     *
     * @param {Array} packets - data packets
     * @protected
     */
    write(packets) {
      this.writable = false;
      encodePayload(packets, (data) => {
        this.doWrite(data, () => {
          this.writable = true;
          this.emitReserved("drain");
        });
      });
    }
    /**
     * Generates uri for connection.
     *
     * @private
     */
    uri() {
      const schema = this.opts.secure ? "https" : "http";
      const query = this.query || {};
      if (false !== this.opts.timestampRequests) {
        query[this.opts.timestampParam] = randomString();
      }
      if (!this.supportsBinary && !query.sid) {
        query.b64 = 1;
      }
      return this.createUri(schema, query);
    }
  };

  // node_modules/engine.io-client/build/esm/contrib/has-cors.js
  var value = false;
  try {
    value = typeof XMLHttpRequest !== "undefined" && "withCredentials" in new XMLHttpRequest();
  } catch (err) {
  }
  var hasCORS = value;

  // node_modules/engine.io-client/build/esm/transports/polling-xhr.js
  function empty() {
  }
  var BaseXHR = class extends Polling {
    /**
     * XHR Polling constructor.
     *
     * @param {Object} opts
     * @package
     */
    constructor(opts) {
      super(opts);
      if (typeof location !== "undefined") {
        const isSSL = "https:" === location.protocol;
        let port = location.port;
        if (!port) {
          port = isSSL ? "443" : "80";
        }
        this.xd = typeof location !== "undefined" && opts.hostname !== location.hostname || port !== opts.port;
      }
    }
    /**
     * Sends data.
     *
     * @param {String} data - data to send.
     * @param {Function} fn - called upon flush.
     * @private
     */
    doWrite(data, fn) {
      const req = this.request({
        method: "POST",
        data
      });
      req.on("success", fn);
      req.on("error", (xhrStatus, context) => {
        this.onError("xhr post error", xhrStatus, context);
      });
    }
    /**
     * Starts a poll cycle.
     *
     * @private
     */
    doPoll() {
      const req = this.request();
      req.on("data", this.onData.bind(this));
      req.on("error", (xhrStatus, context) => {
        this.onError("xhr poll error", xhrStatus, context);
      });
      this.pollXhr = req;
    }
  };
  var Request = class _Request extends Emitter {
    /**
     * Request constructor
     *
     * @param {Object} options
     * @package
     */
    constructor(createRequest, uri, opts) {
      super();
      this.createRequest = createRequest;
      installTimerFunctions(this, opts);
      this._opts = opts;
      this._method = opts.method || "GET";
      this._uri = uri;
      this._data = void 0 !== opts.data ? opts.data : null;
      this._create();
    }
    /**
     * Creates the XHR object and sends the request.
     *
     * @private
     */
    _create() {
      var _a;
      const opts = pick(this._opts, "agent", "pfx", "key", "passphrase", "cert", "ca", "ciphers", "rejectUnauthorized", "autoUnref");
      opts.xdomain = !!this._opts.xd;
      const xhr = this._xhr = this.createRequest(opts);
      try {
        xhr.open(this._method, this._uri, true);
        try {
          if (this._opts.extraHeaders) {
            xhr.setDisableHeaderCheck && xhr.setDisableHeaderCheck(true);
            for (let i in this._opts.extraHeaders) {
              if (this._opts.extraHeaders.hasOwnProperty(i)) {
                xhr.setRequestHeader(i, this._opts.extraHeaders[i]);
              }
            }
          }
        } catch (e) {
        }
        if ("POST" === this._method) {
          try {
            xhr.setRequestHeader("Content-type", "text/plain;charset=UTF-8");
          } catch (e) {
          }
        }
        try {
          xhr.setRequestHeader("Accept", "*/*");
        } catch (e) {
        }
        (_a = this._opts.cookieJar) === null || _a === void 0 ? void 0 : _a.addCookies(xhr);
        if ("withCredentials" in xhr) {
          xhr.withCredentials = this._opts.withCredentials;
        }
        if (this._opts.requestTimeout) {
          xhr.timeout = this._opts.requestTimeout;
        }
        xhr.onreadystatechange = () => {
          var _a2;
          if (xhr.readyState === 3) {
            (_a2 = this._opts.cookieJar) === null || _a2 === void 0 ? void 0 : _a2.parseCookies(
              // @ts-ignore
              xhr.getResponseHeader("set-cookie")
            );
          }
          if (4 !== xhr.readyState)
            return;
          if (200 === xhr.status || 1223 === xhr.status) {
            this._onLoad();
          } else {
            this.setTimeoutFn(() => {
              this._onError(typeof xhr.status === "number" ? xhr.status : 0);
            }, 0);
          }
        };
        xhr.send(this._data);
      } catch (e) {
        this.setTimeoutFn(() => {
          this._onError(e);
        }, 0);
        return;
      }
      if (typeof document !== "undefined") {
        this._index = _Request.requestsCount++;
        _Request.requests[this._index] = this;
      }
    }
    /**
     * Called upon error.
     *
     * @private
     */
    _onError(err) {
      this.emitReserved("error", err, this._xhr);
      this._cleanup(true);
    }
    /**
     * Cleans up house.
     *
     * @private
     */
    _cleanup(fromError) {
      if ("undefined" === typeof this._xhr || null === this._xhr) {
        return;
      }
      this._xhr.onreadystatechange = empty;
      if (fromError) {
        try {
          this._xhr.abort();
        } catch (e) {
        }
      }
      if (typeof document !== "undefined") {
        delete _Request.requests[this._index];
      }
      this._xhr = null;
    }
    /**
     * Called upon load.
     *
     * @private
     */
    _onLoad() {
      const data = this._xhr.responseText;
      if (data !== null) {
        this.emitReserved("data", data);
        this.emitReserved("success");
        this._cleanup();
      }
    }
    /**
     * Aborts the request.
     *
     * @package
     */
    abort() {
      this._cleanup();
    }
  };
  Request.requestsCount = 0;
  Request.requests = {};
  if (typeof document !== "undefined") {
    if (typeof attachEvent === "function") {
      attachEvent("onunload", unloadHandler);
    } else if (typeof addEventListener === "function") {
      const terminationEvent = "onpagehide" in globalThisShim ? "pagehide" : "unload";
      addEventListener(terminationEvent, unloadHandler, false);
    }
  }
  function unloadHandler() {
    for (let i in Request.requests) {
      if (Request.requests.hasOwnProperty(i)) {
        Request.requests[i].abort();
      }
    }
  }
  var hasXHR2 = function() {
    const xhr = newRequest({
      xdomain: false
    });
    return xhr && xhr.responseType !== null;
  }();
  var XHR = class extends BaseXHR {
    constructor(opts) {
      super(opts);
      const forceBase64 = opts && opts.forceBase64;
      this.supportsBinary = hasXHR2 && !forceBase64;
    }
    request(opts = {}) {
      Object.assign(opts, { xd: this.xd }, this.opts);
      return new Request(newRequest, this.uri(), opts);
    }
  };
  function newRequest(opts) {
    const xdomain = opts.xdomain;
    try {
      if ("undefined" !== typeof XMLHttpRequest && (!xdomain || hasCORS)) {
        return new XMLHttpRequest();
      }
    } catch (e) {
    }
    if (!xdomain) {
      try {
        return new globalThisShim[["Active"].concat("Object").join("X")]("Microsoft.XMLHTTP");
      } catch (e) {
      }
    }
  }

  // node_modules/engine.io-client/build/esm/transports/websocket.js
  var isReactNative = typeof navigator !== "undefined" && typeof navigator.product === "string" && navigator.product.toLowerCase() === "reactnative";
  var BaseWS = class extends Transport {
    get name() {
      return "websocket";
    }
    doOpen() {
      const uri = this.uri();
      const protocols = this.opts.protocols;
      const opts = isReactNative ? {} : pick(this.opts, "agent", "perMessageDeflate", "pfx", "key", "passphrase", "cert", "ca", "ciphers", "rejectUnauthorized", "localAddress", "protocolVersion", "origin", "maxPayload", "family", "checkServerIdentity");
      if (this.opts.extraHeaders) {
        opts.headers = this.opts.extraHeaders;
      }
      try {
        this.ws = this.createSocket(uri, protocols, opts);
      } catch (err) {
        return this.emitReserved("error", err);
      }
      this.ws.binaryType = this.socket.binaryType;
      this.addEventListeners();
    }
    /**
     * Adds event listeners to the socket
     *
     * @private
     */
    addEventListeners() {
      this.ws.onopen = () => {
        if (this.opts.autoUnref) {
          this.ws._socket.unref();
        }
        this.onOpen();
      };
      this.ws.onclose = (closeEvent) => this.onClose({
        description: "websocket connection closed",
        context: closeEvent
      });
      this.ws.onmessage = (ev) => this.onData(ev.data);
      this.ws.onerror = (e) => this.onError("websocket error", e);
    }
    write(packets) {
      this.writable = false;
      for (let i = 0; i < packets.length; i++) {
        const packet = packets[i];
        const lastPacket = i === packets.length - 1;
        encodePacket(packet, this.supportsBinary, (data) => {
          try {
            this.doWrite(packet, data);
          } catch (e) {
          }
          if (lastPacket) {
            nextTick(() => {
              this.writable = true;
              this.emitReserved("drain");
            }, this.setTimeoutFn);
          }
        });
      }
    }
    doClose() {
      if (typeof this.ws !== "undefined") {
        this.ws.onerror = () => {
        };
        this.ws.close();
        this.ws = null;
      }
    }
    /**
     * Generates uri for connection.
     *
     * @private
     */
    uri() {
      const schema = this.opts.secure ? "wss" : "ws";
      const query = this.query || {};
      if (this.opts.timestampRequests) {
        query[this.opts.timestampParam] = randomString();
      }
      if (!this.supportsBinary) {
        query.b64 = 1;
      }
      return this.createUri(schema, query);
    }
  };
  var WebSocketCtor = globalThisShim.WebSocket || globalThisShim.MozWebSocket;
  var WS = class extends BaseWS {
    createSocket(uri, protocols, opts) {
      return !isReactNative ? protocols ? new WebSocketCtor(uri, protocols) : new WebSocketCtor(uri) : new WebSocketCtor(uri, protocols, opts);
    }
    doWrite(_packet, data) {
      this.ws.send(data);
    }
  };

  // node_modules/engine.io-client/build/esm/transports/webtransport.js
  var WT = class extends Transport {
    get name() {
      return "webtransport";
    }
    doOpen() {
      try {
        this._transport = new WebTransport(this.createUri("https"), this.opts.transportOptions[this.name]);
      } catch (err) {
        return this.emitReserved("error", err);
      }
      this._transport.closed.then(() => {
        this.onClose();
      }).catch((err) => {
        this.onError("webtransport error", err);
      });
      this._transport.ready.then(() => {
        this._transport.createBidirectionalStream().then((stream) => {
          const decoderStream = createPacketDecoderStream(Number.MAX_SAFE_INTEGER, this.socket.binaryType);
          const reader = stream.readable.pipeThrough(decoderStream).getReader();
          const encoderStream = createPacketEncoderStream();
          encoderStream.readable.pipeTo(stream.writable);
          this._writer = encoderStream.writable.getWriter();
          const read = () => {
            reader.read().then(({ done, value: value2 }) => {
              if (done) {
                return;
              }
              this.onPacket(value2);
              read();
            }).catch((err) => {
            });
          };
          read();
          const packet = { type: "open" };
          if (this.query.sid) {
            packet.data = `{"sid":"${this.query.sid}"}`;
          }
          this._writer.write(packet).then(() => this.onOpen());
        });
      });
    }
    write(packets) {
      this.writable = false;
      for (let i = 0; i < packets.length; i++) {
        const packet = packets[i];
        const lastPacket = i === packets.length - 1;
        this._writer.write(packet).then(() => {
          if (lastPacket) {
            nextTick(() => {
              this.writable = true;
              this.emitReserved("drain");
            }, this.setTimeoutFn);
          }
        });
      }
    }
    doClose() {
      var _a;
      (_a = this._transport) === null || _a === void 0 ? void 0 : _a.close();
    }
  };

  // node_modules/engine.io-client/build/esm/transports/index.js
  var transports = {
    websocket: WS,
    webtransport: WT,
    polling: XHR
  };

  // node_modules/engine.io-client/build/esm/contrib/parseuri.js
  var re = /^(?:(?![^:@\/?#]+:[^:@\/]*@)(http|https|ws|wss):\/\/)?((?:(([^:@\/?#]*)(?::([^:@\/?#]*))?)?@)?((?:[a-f0-9]{0,4}:){2,7}[a-f0-9]{0,4}|[^:\/?#]*)(?::(\d*))?)(((\/(?:[^?#](?![^?#\/]*\.[^?#\/.]+(?:[?#]|$)))*\/?)?([^?#\/]*))(?:\?([^#]*))?(?:#(.*))?)/;
  var parts = [
    "source",
    "protocol",
    "authority",
    "userInfo",
    "user",
    "password",
    "host",
    "port",
    "relative",
    "path",
    "directory",
    "file",
    "query",
    "anchor"
  ];
  function parse(str) {
    if (str.length > 8e3) {
      throw "URI too long";
    }
    const src = str, b = str.indexOf("["), e = str.indexOf("]");
    if (b != -1 && e != -1) {
      str = str.substring(0, b) + str.substring(b, e).replace(/:/g, ";") + str.substring(e, str.length);
    }
    let m = re.exec(str || ""), uri = {}, i = 14;
    while (i--) {
      uri[parts[i]] = m[i] || "";
    }
    if (b != -1 && e != -1) {
      uri.source = src;
      uri.host = uri.host.substring(1, uri.host.length - 1).replace(/;/g, ":");
      uri.authority = uri.authority.replace("[", "").replace("]", "").replace(/;/g, ":");
      uri.ipv6uri = true;
    }
    uri.pathNames = pathNames(uri, uri["path"]);
    uri.queryKey = queryKey(uri, uri["query"]);
    return uri;
  }
  function pathNames(obj, path) {
    const regx = /\/{2,9}/g, names = path.replace(regx, "/").split("/");
    if (path.slice(0, 1) == "/" || path.length === 0) {
      names.splice(0, 1);
    }
    if (path.slice(-1) == "/") {
      names.splice(names.length - 1, 1);
    }
    return names;
  }
  function queryKey(uri, query) {
    const data = {};
    query.replace(/(?:^|&)([^&=]*)=?([^&]*)/g, function($0, $1, $2) {
      if ($1) {
        data[$1] = $2;
      }
    });
    return data;
  }

  // node_modules/engine.io-client/build/esm/socket.js
  var withEventListeners = typeof addEventListener === "function" && typeof removeEventListener === "function";
  var OFFLINE_EVENT_LISTENERS = [];
  if (withEventListeners) {
    addEventListener("offline", () => {
      OFFLINE_EVENT_LISTENERS.forEach((listener) => listener());
    }, false);
  }
  var Socket = class _Socket extends Emitter {
    constructor(uri, opts = {}) {
      var _a, _b;
      super();
      this.binaryType = defaultBinaryType;
      this.writeBuffer = [];
      this._prevBufferLen = 0;
      this._upgrades = [];
      this._pingInterval = -1;
      this._pingTimeout = -1;
      this._maxPayload = -1;
      this._pingTimeoutTime = Infinity;
      if (uri && "object" === typeof uri) {
        opts = uri;
        uri = null;
      }
      if (uri) {
        const parsedUri = parse(uri);
        opts.hostname = parsedUri.host;
        opts.secure = parsedUri.protocol === "https" || parsedUri.protocol === "wss";
        opts.port = parsedUri.port;
        if (parsedUri.query)
          opts.query = parsedUri.query;
      } else if (opts.host) {
        opts.hostname = parse(opts.host).host;
      }
      installTimerFunctions(this, opts);
      this.secure = null != opts.secure ? opts.secure : typeof location !== "undefined" && "https:" === location.protocol;
      if (opts.hostname && !opts.port) {
        opts.port = this.secure ? "443" : "80";
      }
      this.hostname = opts.hostname || (typeof location !== "undefined" ? location.hostname : "localhost");
      this.port = opts.port || (typeof location !== "undefined" && location.port ? location.port : this.secure ? "443" : "80");
      if (opts.transportImplementations && opts.transports) {
        throw new Error("specifying both 'transportImplementations' and 'transports' options is not supported");
      }
      if (opts.transportImplementations || ((_a = opts.transports) === null || _a === void 0 ? void 0 : _a.length) && typeof opts.transports[0] === "function") {
        this.transports = [];
        this._transportsByName = /* @__PURE__ */ Object.create(null);
        ((_b = opts.transportImplementations) !== null && _b !== void 0 ? _b : opts.transports).forEach((t) => {
          const transportName = t.prototype.name;
          this.transports.push(transportName);
          this._transportsByName[transportName] = t;
        });
      } else {
        this.transports = opts.transports ? [...opts.transports] : ["polling", "websocket", "webtransport"];
        this._transportsByName = transports;
      }
      this.opts = Object.assign({
        path: "/engine.io",
        agent: false,
        withCredentials: false,
        upgrade: true,
        timestampParam: "t",
        rememberUpgrade: false,
        addTrailingSlash: true,
        rejectUnauthorized: true,
        perMessageDeflate: {
          threshold: 1024
        },
        transportOptions: {},
        closeOnBeforeunload: false
      }, opts);
      this.opts.path = this.opts.path.replace(/\/$/, "") + (this.opts.addTrailingSlash ? "/" : "");
      if (typeof this.opts.query === "string") {
        this.opts.query = decode2(this.opts.query);
      }
      if (withEventListeners) {
        if (this.opts.closeOnBeforeunload) {
          this._beforeunloadEventListener = () => {
            if (this.transport) {
              this.transport.removeAllListeners();
              this.transport.close();
            }
          };
          addEventListener("beforeunload", this._beforeunloadEventListener, false);
        }
        if (this.hostname !== "localhost") {
          this._offlineEventListener = () => {
            this._onClose("transport close", {
              description: "network connection lost"
            });
          };
          OFFLINE_EVENT_LISTENERS.push(this._offlineEventListener);
        }
      }
      if (this.opts.withCredentials) {
        this._cookieJar = createCookieJar();
      }
      this._open();
    }
    /**
     * Creates transport of the given type.
     *
     * @param {String} name - transport name
     * @return {Transport}
     * @private
     */
    createTransport(name) {
      const query = Object.assign({}, this.opts.query);
      query.EIO = protocol;
      query.transport = name;
      if (this.id)
        query.sid = this.id;
      const opts = Object.assign({}, this.opts, {
        query,
        socket: this,
        hostname: this.hostname,
        secure: this.secure,
        port: this.port
      }, this.opts.transportOptions[name]);
      return new this._transportsByName[name](opts);
    }
    /**
     * Initializes transport to use and starts probe.
     *
     * @private
     */
    _open() {
      if (this.transports.length === 0) {
        this.setTimeoutFn(() => {
          this.emitReserved("error", "No transports available");
        }, 0);
        return;
      }
      const transportName = this.opts.rememberUpgrade && _Socket.priorWebsocketSuccess && this.transports.indexOf("websocket") !== -1 ? "websocket" : this.transports[0];
      this.readyState = "opening";
      const transport = this.createTransport(transportName);
      transport.open();
      this.setTransport(transport);
    }
    /**
     * Sets the current transport. Disables the existing one (if any).
     *
     * @private
     */
    setTransport(transport) {
      if (this.transport) {
        this.transport.removeAllListeners();
      }
      this.transport = transport;
      transport.on("drain", this._onDrain.bind(this)).on("packet", this._onPacket.bind(this)).on("error", this._onError.bind(this)).on("close", (reason) => this._onClose("transport close", reason));
    }
    /**
     * Probes a transport.
     *
     * @param {String} name - transport name
     * @private
     */
    _probe(name) {
      let transport = this.createTransport(name);
      let failed = false;
      _Socket.priorWebsocketSuccess = false;
      const onTransportOpen = () => {
        if (failed)
          return;
        transport.send([{ type: "ping", data: "probe" }]);
        transport.once("packet", (msg) => {
          if (failed)
            return;
          if ("pong" === msg.type && "probe" === msg.data) {
            this.upgrading = true;
            this.emitReserved("upgrading", transport);
            if (!transport)
              return;
            _Socket.priorWebsocketSuccess = "websocket" === transport.name;
            this.transport.pause(() => {
              if (failed)
                return;
              if ("closed" === this.readyState)
                return;
              cleanup();
              this.setTransport(transport);
              transport.send([{ type: "upgrade" }]);
              this.emitReserved("upgrade", transport);
              transport = null;
              this.upgrading = false;
              this.flush();
            });
          } else {
            const err = new Error("probe error");
            err.transport = transport.name;
            this.emitReserved("upgradeError", err);
          }
        });
      };
      function freezeTransport() {
        if (failed)
          return;
        failed = true;
        cleanup();
        transport.close();
        transport = null;
      }
      const onerror = (err) => {
        const error = new Error("probe error: " + err);
        error.transport = transport.name;
        freezeTransport();
        this.emitReserved("upgradeError", error);
      };
      function onTransportClose() {
        onerror("transport closed");
      }
      function onclose() {
        onerror("socket closed");
      }
      function onupgrade(to) {
        if (transport && to.name !== transport.name) {
          freezeTransport();
        }
      }
      const cleanup = () => {
        transport.removeListener("open", onTransportOpen);
        transport.removeListener("error", onerror);
        transport.removeListener("close", onTransportClose);
        this.off("close", onclose);
        this.off("upgrading", onupgrade);
      };
      transport.once("open", onTransportOpen);
      transport.once("error", onerror);
      transport.once("close", onTransportClose);
      this.once("close", onclose);
      this.once("upgrading", onupgrade);
      if (this._upgrades.indexOf("webtransport") !== -1 && name !== "webtransport") {
        this.setTimeoutFn(() => {
          if (!failed) {
            transport.open();
          }
        }, 200);
      } else {
        transport.open();
      }
    }
    /**
     * Called when connection is deemed open.
     *
     * @private
     */
    onOpen() {
      this.readyState = "open";
      _Socket.priorWebsocketSuccess = "websocket" === this.transport.name;
      this.emitReserved("open");
      this.flush();
      if ("open" === this.readyState && this.opts.upgrade) {
        for (let i = 0; i < this._upgrades.length; i++) {
          this._probe(this._upgrades[i]);
        }
      }
    }
    /**
     * Handles a packet.
     *
     * @private
     */
    _onPacket(packet) {
      if ("opening" === this.readyState || "open" === this.readyState || "closing" === this.readyState) {
        this.emitReserved("packet", packet);
        this.emitReserved("heartbeat");
        switch (packet.type) {
          case "open":
            this.onHandshake(JSON.parse(packet.data));
            break;
          case "ping":
            this._sendPacket("pong");
            this.emitReserved("ping");
            this.emitReserved("pong");
            this._resetPingTimeout();
            break;
          case "error":
            const err = new Error("server error");
            err.code = packet.data;
            this._onError(err);
            break;
          case "message":
            this.emitReserved("data", packet.data);
            this.emitReserved("message", packet.data);
            break;
        }
      } else {
      }
    }
    /**
     * Called upon handshake completion.
     *
     * @param {Object} data - handshake obj
     * @private
     */
    onHandshake(data) {
      this.emitReserved("handshake", data);
      this.id = data.sid;
      this.transport.query.sid = data.sid;
      this._upgrades = this._filterUpgrades(data.upgrades);
      this._pingInterval = data.pingInterval;
      this._pingTimeout = data.pingTimeout;
      this._maxPayload = data.maxPayload;
      this.onOpen();
      if ("closed" === this.readyState)
        return;
      this._resetPingTimeout();
    }
    /**
     * Sets and resets ping timeout timer based on server pings.
     *
     * @private
     */
    _resetPingTimeout() {
      this.clearTimeoutFn(this._pingTimeoutTimer);
      const delay = this._pingInterval + this._pingTimeout;
      this._pingTimeoutTime = Date.now() + delay;
      this._pingTimeoutTimer = this.setTimeoutFn(() => {
        this._onClose("ping timeout");
      }, delay);
      if (this.opts.autoUnref) {
        this._pingTimeoutTimer.unref();
      }
    }
    /**
     * Called on `drain` event
     *
     * @private
     */
    _onDrain() {
      this.writeBuffer.splice(0, this._prevBufferLen);
      this._prevBufferLen = 0;
      if (0 === this.writeBuffer.length) {
        this.emitReserved("drain");
      } else {
        this.flush();
      }
    }
    /**
     * Flush write buffers.
     *
     * @private
     */
    flush() {
      if ("closed" !== this.readyState && this.transport.writable && !this.upgrading && this.writeBuffer.length) {
        const packets = this._getWritablePackets();
        this.transport.send(packets);
        this._prevBufferLen = packets.length;
        this.emitReserved("flush");
      }
    }
    /**
     * Ensure the encoded size of the writeBuffer is below the maxPayload value sent by the server (only for HTTP
     * long-polling)
     *
     * @private
     */
    _getWritablePackets() {
      const shouldCheckPayloadSize = this._maxPayload && this.transport.name === "polling" && this.writeBuffer.length > 1;
      if (!shouldCheckPayloadSize) {
        return this.writeBuffer;
      }
      let payloadSize = 1;
      for (let i = 0; i < this.writeBuffer.length; i++) {
        const data = this.writeBuffer[i].data;
        if (data) {
          payloadSize += byteLength(data);
        }
        if (i > 0 && payloadSize > this._maxPayload) {
          return this.writeBuffer.slice(0, i);
        }
        payloadSize += 2;
      }
      return this.writeBuffer;
    }
    /**
     * Checks whether the heartbeat timer has expired but the socket has not yet been notified.
     *
     * Note: this method is private for now because it does not really fit the WebSocket API, but if we put it in the
     * `write()` method then the message would not be buffered by the Socket.IO client.
     *
     * @return {boolean}
     * @private
     */
    /* private */
    _hasPingExpired() {
      if (!this._pingTimeoutTime)
        return true;
      const hasExpired = Date.now() > this._pingTimeoutTime;
      if (hasExpired) {
        this._pingTimeoutTime = 0;
        nextTick(() => {
          this._onClose("ping timeout");
        }, this.setTimeoutFn);
      }
      return hasExpired;
    }
    /**
     * Sends a message.
     *
     * @param {String} msg - message.
     * @param {Object} options.
     * @param {Function} fn - callback function.
     * @return {Socket} for chaining.
     */
    write(msg, options, fn) {
      this._sendPacket("message", msg, options, fn);
      return this;
    }
    /**
     * Sends a message. Alias of {@link Socket#write}.
     *
     * @param {String} msg - message.
     * @param {Object} options.
     * @param {Function} fn - callback function.
     * @return {Socket} for chaining.
     */
    send(msg, options, fn) {
      this._sendPacket("message", msg, options, fn);
      return this;
    }
    /**
     * Sends a packet.
     *
     * @param {String} type - packet type.
     * @param {String} data.
     * @param {Object} options.
     * @param {Function} fn - callback function.
     * @private
     */
    _sendPacket(type, data, options, fn) {
      if ("function" === typeof data) {
        fn = data;
        data = void 0;
      }
      if ("function" === typeof options) {
        fn = options;
        options = null;
      }
      if ("closing" === this.readyState || "closed" === this.readyState) {
        return;
      }
      options = options || {};
      options.compress = false !== options.compress;
      const packet = {
        type,
        data,
        options
      };
      this.emitReserved("packetCreate", packet);
      this.writeBuffer.push(packet);
      if (fn)
        this.once("flush", fn);
      this.flush();
    }
    /**
     * Closes the connection.
     */
    close() {
      const close = () => {
        this._onClose("forced close");
        this.transport.close();
      };
      const cleanupAndClose = () => {
        this.off("upgrade", cleanupAndClose);
        this.off("upgradeError", cleanupAndClose);
        close();
      };
      const waitForUpgrade = () => {
        this.once("upgrade", cleanupAndClose);
        this.once("upgradeError", cleanupAndClose);
      };
      if ("opening" === this.readyState || "open" === this.readyState) {
        this.readyState = "closing";
        if (this.writeBuffer.length) {
          this.once("drain", () => {
            if (this.upgrading) {
              waitForUpgrade();
            } else {
              close();
            }
          });
        } else if (this.upgrading) {
          waitForUpgrade();
        } else {
          close();
        }
      }
      return this;
    }
    /**
     * Called upon transport error
     *
     * @private
     */
    _onError(err) {
      _Socket.priorWebsocketSuccess = false;
      if (this.opts.tryAllTransports && this.transports.length > 1 && this.readyState === "opening") {
        this.transports.shift();
        return this._open();
      }
      this.emitReserved("error", err);
      this._onClose("transport error", err);
    }
    /**
     * Called upon transport close.
     *
     * @private
     */
    _onClose(reason, description) {
      if ("opening" === this.readyState || "open" === this.readyState || "closing" === this.readyState) {
        this.clearTimeoutFn(this._pingTimeoutTimer);
        this.transport.removeAllListeners("close");
        this.transport.close();
        this.transport.removeAllListeners();
        if (withEventListeners) {
          if (this._beforeunloadEventListener) {
            removeEventListener("beforeunload", this._beforeunloadEventListener, false);
          }
          if (this._offlineEventListener) {
            const i = OFFLINE_EVENT_LISTENERS.indexOf(this._offlineEventListener);
            if (i !== -1) {
              OFFLINE_EVENT_LISTENERS.splice(i, 1);
            }
          }
        }
        this.readyState = "closed";
        this.id = null;
        this.emitReserved("close", reason, description);
        this.writeBuffer = [];
        this._prevBufferLen = 0;
      }
    }
    /**
     * Filters upgrades, returning only those matching client transports.
     *
     * @param {Array} upgrades - server upgrades
     * @private
     */
    _filterUpgrades(upgrades) {
      const filteredUpgrades = [];
      for (let i = 0; i < upgrades.length; i++) {
        if (~this.transports.indexOf(upgrades[i]))
          filteredUpgrades.push(upgrades[i]);
      }
      return filteredUpgrades;
    }
  };
  Socket.protocol = protocol;

  // node_modules/engine.io-client/build/esm/index.js
  var protocol2 = Socket.protocol;

  // node_modules/socket.io-client/build/esm/url.js
  function url(uri, path = "", loc) {
    let obj = uri;
    loc = loc || typeof location !== "undefined" && location;
    if (null == uri)
      uri = loc.protocol + "//" + loc.host;
    if (typeof uri === "string") {
      if ("/" === uri.charAt(0)) {
        if ("/" === uri.charAt(1)) {
          uri = loc.protocol + uri;
        } else {
          uri = loc.host + uri;
        }
      }
      if (!/^(https?|wss?):\/\//.test(uri)) {
        if ("undefined" !== typeof loc) {
          uri = loc.protocol + "//" + uri;
        } else {
          uri = "https://" + uri;
        }
      }
      obj = parse(uri);
    }
    if (!obj.port) {
      if (/^(http|ws)$/.test(obj.protocol)) {
        obj.port = "80";
      } else if (/^(http|ws)s$/.test(obj.protocol)) {
        obj.port = "443";
      }
    }
    obj.path = obj.path || "/";
    const ipv6 = obj.host.indexOf(":") !== -1;
    const host = ipv6 ? "[" + obj.host + "]" : obj.host;
    obj.id = obj.protocol + "://" + host + ":" + obj.port + path;
    obj.href = obj.protocol + "://" + host + (loc && loc.port === obj.port ? "" : ":" + obj.port);
    return obj;
  }

  // node_modules/socket.io-parser/build/esm/index.js
  var esm_exports = {};
  __export(esm_exports, {
    Decoder: () => Decoder,
    Encoder: () => Encoder,
    PacketType: () => PacketType,
    isPacketValid: () => isPacketValid,
    protocol: () => protocol3
  });

  // node_modules/socket.io-parser/build/esm/is-binary.js
  var withNativeArrayBuffer3 = typeof ArrayBuffer === "function";
  var isView2 = (obj) => {
    return typeof ArrayBuffer.isView === "function" ? ArrayBuffer.isView(obj) : obj.buffer instanceof ArrayBuffer;
  };
  var toString = Object.prototype.toString;
  var withNativeBlob2 = typeof Blob === "function" || typeof Blob !== "undefined" && toString.call(Blob) === "[object BlobConstructor]";
  var withNativeFile = typeof File === "function" || typeof File !== "undefined" && toString.call(File) === "[object FileConstructor]";
  function isBinary(obj) {
    return withNativeArrayBuffer3 && (obj instanceof ArrayBuffer || isView2(obj)) || withNativeBlob2 && obj instanceof Blob || withNativeFile && obj instanceof File;
  }
  function hasBinary(obj, toJSON) {
    if (!obj || typeof obj !== "object") {
      return false;
    }
    if (Array.isArray(obj)) {
      for (let i = 0, l = obj.length; i < l; i++) {
        if (hasBinary(obj[i])) {
          return true;
        }
      }
      return false;
    }
    if (isBinary(obj)) {
      return true;
    }
    if (obj.toJSON && typeof obj.toJSON === "function" && arguments.length === 1) {
      return hasBinary(obj.toJSON(), true);
    }
    for (const key in obj) {
      if (Object.prototype.hasOwnProperty.call(obj, key) && hasBinary(obj[key])) {
        return true;
      }
    }
    return false;
  }

  // node_modules/socket.io-parser/build/esm/binary.js
  function deconstructPacket(packet) {
    const buffers = [];
    const packetData = packet.data;
    const pack = packet;
    pack.data = _deconstructPacket(packetData, buffers);
    pack.attachments = buffers.length;
    return { packet: pack, buffers };
  }
  function _deconstructPacket(data, buffers, toJSON) {
    if (!data)
      return data;
    if (isBinary(data)) {
      const placeholder = { _placeholder: true, num: buffers.length };
      buffers.push(data);
      return placeholder;
    } else if (Array.isArray(data)) {
      const newData = new Array(data.length);
      for (let i = 0; i < data.length; i++) {
        newData[i] = _deconstructPacket(data[i], buffers);
      }
      return newData;
    } else if (typeof data === "object" && !(data instanceof Date)) {
      if (data.toJSON && typeof data.toJSON === "function" && !toJSON) {
        return _deconstructPacket(data.toJSON(), buffers, true);
      }
      const newData = {};
      for (const key in data) {
        if (Object.prototype.hasOwnProperty.call(data, key)) {
          newData[key] = _deconstructPacket(data[key], buffers);
        }
      }
      return newData;
    }
    return data;
  }
  function reconstructPacket(packet, buffers) {
    packet.data = _reconstructPacket(packet.data, buffers);
    delete packet.attachments;
    return packet;
  }
  function _reconstructPacket(data, buffers) {
    if (!data)
      return data;
    if (data && data._placeholder === true) {
      const isIndexValid = typeof data.num === "number" && data.num >= 0 && data.num < buffers.length;
      if (isIndexValid) {
        return buffers[data.num];
      } else {
        throw new Error("illegal attachments");
      }
    } else if (Array.isArray(data)) {
      for (let i = 0; i < data.length; i++) {
        data[i] = _reconstructPacket(data[i], buffers);
      }
    } else if (typeof data === "object") {
      for (const key in data) {
        if (Object.prototype.hasOwnProperty.call(data, key)) {
          data[key] = _reconstructPacket(data[key], buffers);
        }
      }
    }
    return data;
  }

  // node_modules/socket.io-parser/build/esm/index.js
  var RESERVED_EVENTS = [
    "connect",
    // used on the client side
    "connect_error",
    // used on the client side
    "disconnect",
    // used on both sides
    "disconnecting",
    // used on the server side
    "newListener",
    // used by the Node.js EventEmitter
    "removeListener"
    // used by the Node.js EventEmitter
  ];
  var protocol3 = 5;
  var PacketType;
  (function(PacketType2) {
    PacketType2[PacketType2["CONNECT"] = 0] = "CONNECT";
    PacketType2[PacketType2["DISCONNECT"] = 1] = "DISCONNECT";
    PacketType2[PacketType2["EVENT"] = 2] = "EVENT";
    PacketType2[PacketType2["ACK"] = 3] = "ACK";
    PacketType2[PacketType2["CONNECT_ERROR"] = 4] = "CONNECT_ERROR";
    PacketType2[PacketType2["BINARY_EVENT"] = 5] = "BINARY_EVENT";
    PacketType2[PacketType2["BINARY_ACK"] = 6] = "BINARY_ACK";
  })(PacketType || (PacketType = {}));
  var Encoder = class {
    /**
     * Encoder constructor
     *
     * @param {function} replacer - custom replacer to pass down to JSON.parse
     */
    constructor(replacer) {
      this.replacer = replacer;
    }
    /**
     * Encode a packet as a single string if non-binary, or as a
     * buffer sequence, depending on packet type.
     *
     * @param {Object} obj - packet object
     */
    encode(obj) {
      if (obj.type === PacketType.EVENT || obj.type === PacketType.ACK) {
        if (hasBinary(obj)) {
          return this.encodeAsBinary({
            type: obj.type === PacketType.EVENT ? PacketType.BINARY_EVENT : PacketType.BINARY_ACK,
            nsp: obj.nsp,
            data: obj.data,
            id: obj.id
          });
        }
      }
      return [this.encodeAsString(obj)];
    }
    /**
     * Encode packet as string.
     */
    encodeAsString(obj) {
      let str = "" + obj.type;
      if (obj.type === PacketType.BINARY_EVENT || obj.type === PacketType.BINARY_ACK) {
        str += obj.attachments + "-";
      }
      if (obj.nsp && "/" !== obj.nsp) {
        str += obj.nsp + ",";
      }
      if (null != obj.id) {
        str += obj.id;
      }
      if (null != obj.data) {
        str += JSON.stringify(obj.data, this.replacer);
      }
      return str;
    }
    /**
     * Encode packet as 'buffer sequence' by removing blobs, and
     * deconstructing packet into object with placeholders and
     * a list of buffers.
     */
    encodeAsBinary(obj) {
      const deconstruction = deconstructPacket(obj);
      const pack = this.encodeAsString(deconstruction.packet);
      const buffers = deconstruction.buffers;
      buffers.unshift(pack);
      return buffers;
    }
  };
  var Decoder = class _Decoder extends Emitter {
    /**
     * Decoder constructor
     */
    constructor(opts) {
      super();
      this.opts = Object.assign({
        reviver: void 0,
        maxAttachments: 10
      }, typeof opts === "function" ? { reviver: opts } : opts);
    }
    /**
     * Decodes an encoded packet string into packet JSON.
     *
     * @param {String} obj - encoded packet
     */
    add(obj) {
      let packet;
      if (typeof obj === "string") {
        if (this.reconstructor) {
          throw new Error("got plaintext data when reconstructing a packet");
        }
        packet = this.decodeString(obj);
        const isBinaryEvent = packet.type === PacketType.BINARY_EVENT;
        if (isBinaryEvent || packet.type === PacketType.BINARY_ACK) {
          packet.type = isBinaryEvent ? PacketType.EVENT : PacketType.ACK;
          this.reconstructor = new BinaryReconstructor(packet);
        } else {
          super.emitReserved("decoded", packet);
        }
      } else if (isBinary(obj) || obj.base64) {
        if (!this.reconstructor) {
          throw new Error("got binary data when not reconstructing a packet");
        } else {
          packet = this.reconstructor.takeBinaryData(obj);
          if (packet) {
            this.reconstructor = null;
            super.emitReserved("decoded", packet);
          }
        }
      } else {
        throw new Error("Unknown type: " + obj);
      }
    }
    /**
     * Decode a packet String (JSON data)
     *
     * @param {String} str
     * @return {Object} packet
     */
    decodeString(str) {
      let i = 0;
      const p = {
        type: Number(str.charAt(0))
      };
      if (PacketType[p.type] === void 0) {
        throw new Error("unknown packet type " + p.type);
      }
      if (p.type === PacketType.BINARY_EVENT || p.type === PacketType.BINARY_ACK) {
        const start = i + 1;
        while (str.charAt(++i) !== "-" && i != str.length) {
        }
        const buf = str.substring(start, i);
        if (buf != Number(buf) || str.charAt(i) !== "-") {
          throw new Error("Illegal attachments");
        }
        const n = Number(buf);
        if (!isInteger(n) || n < 1) {
          throw new Error("Illegal attachments");
        } else if (n > this.opts.maxAttachments) {
          throw new Error("too many attachments");
        }
        p.attachments = n;
      }
      if ("/" === str.charAt(i + 1)) {
        const start = i + 1;
        while (++i) {
          const c = str.charAt(i);
          if ("," === c)
            break;
          if (i === str.length)
            break;
        }
        p.nsp = str.substring(start, i);
      } else {
        p.nsp = "/";
      }
      const next = str.charAt(i + 1);
      if ("" !== next && Number(next) == next) {
        const start = i + 1;
        while (++i) {
          const c = str.charAt(i);
          if (null == c || Number(c) != c) {
            --i;
            break;
          }
          if (i === str.length)
            break;
        }
        p.id = Number(str.substring(start, i + 1));
      }
      if (str.charAt(++i)) {
        const payload = this.tryParse(str.substr(i));
        if (_Decoder.isPayloadValid(p.type, payload)) {
          p.data = payload;
        } else {
          throw new Error("invalid payload");
        }
      }
      return p;
    }
    tryParse(str) {
      try {
        return JSON.parse(str, this.opts.reviver);
      } catch (e) {
        return false;
      }
    }
    static isPayloadValid(type, payload) {
      switch (type) {
        case PacketType.CONNECT:
          return isObject(payload);
        case PacketType.DISCONNECT:
          return payload === void 0;
        case PacketType.CONNECT_ERROR:
          return typeof payload === "string" || isObject(payload);
        case PacketType.EVENT:
        case PacketType.BINARY_EVENT:
          return Array.isArray(payload) && (typeof payload[0] === "number" || typeof payload[0] === "string" && RESERVED_EVENTS.indexOf(payload[0]) === -1);
        case PacketType.ACK:
        case PacketType.BINARY_ACK:
          return Array.isArray(payload);
      }
    }
    /**
     * Deallocates a parser's resources
     */
    destroy() {
      if (this.reconstructor) {
        this.reconstructor.finishedReconstruction();
        this.reconstructor = null;
      }
    }
  };
  var BinaryReconstructor = class {
    constructor(packet) {
      this.packet = packet;
      this.buffers = [];
      this.reconPack = packet;
    }
    /**
     * Method to be called when binary data received from connection
     * after a BINARY_EVENT packet.
     *
     * @param {Buffer | ArrayBuffer} binData - the raw binary data received
     * @return {null | Object} returns null if more binary data is expected or
     *   a reconstructed packet object if all buffers have been received.
     */
    takeBinaryData(binData) {
      this.buffers.push(binData);
      if (this.buffers.length === this.reconPack.attachments) {
        const packet = reconstructPacket(this.reconPack, this.buffers);
        this.finishedReconstruction();
        return packet;
      }
      return null;
    }
    /**
     * Cleans up binary packet reconstruction variables.
     */
    finishedReconstruction() {
      this.reconPack = null;
      this.buffers = [];
    }
  };
  function isNamespaceValid(nsp) {
    return typeof nsp === "string";
  }
  var isInteger = Number.isInteger || function(value2) {
    return typeof value2 === "number" && isFinite(value2) && Math.floor(value2) === value2;
  };
  function isAckIdValid(id) {
    return id === void 0 || isInteger(id);
  }
  function isObject(value2) {
    return Object.prototype.toString.call(value2) === "[object Object]";
  }
  function isDataValid(type, payload) {
    switch (type) {
      case PacketType.CONNECT:
        return payload === void 0 || isObject(payload);
      case PacketType.DISCONNECT:
        return payload === void 0;
      case PacketType.EVENT:
        return Array.isArray(payload) && (typeof payload[0] === "number" || typeof payload[0] === "string" && RESERVED_EVENTS.indexOf(payload[0]) === -1);
      case PacketType.ACK:
        return Array.isArray(payload);
      case PacketType.CONNECT_ERROR:
        return typeof payload === "string" || isObject(payload);
      default:
        return false;
    }
  }
  function isPacketValid(packet) {
    return isNamespaceValid(packet.nsp) && isAckIdValid(packet.id) && isDataValid(packet.type, packet.data);
  }

  // node_modules/socket.io-client/build/esm/on.js
  function on(obj, ev, fn) {
    obj.on(ev, fn);
    return function subDestroy() {
      obj.off(ev, fn);
    };
  }

  // node_modules/socket.io-client/build/esm/socket.js
  var RESERVED_EVENTS2 = Object.freeze({
    connect: 1,
    connect_error: 1,
    disconnect: 1,
    disconnecting: 1,
    // EventEmitter reserved events: https://nodejs.org/api/events.html#events_event_newlistener
    newListener: 1,
    removeListener: 1
  });
  var Socket2 = class extends Emitter {
    /**
     * `Socket` constructor.
     */
    constructor(io, nsp, opts) {
      super();
      this.connected = false;
      this.recovered = false;
      this.receiveBuffer = [];
      this.sendBuffer = [];
      this._queue = [];
      this._queueSeq = 0;
      this.ids = 0;
      this.acks = {};
      this.flags = {};
      this.io = io;
      this.nsp = nsp;
      if (opts && opts.auth) {
        this.auth = opts.auth;
      }
      this._opts = Object.assign({}, opts);
      if (this.io._autoConnect)
        this.open();
    }
    /**
     * Whether the socket is currently disconnected
     *
     * @example
     * const socket = io();
     *
     * socket.on("connect", () => {
     *   console.log(socket.disconnected); // false
     * });
     *
     * socket.on("disconnect", () => {
     *   console.log(socket.disconnected); // true
     * });
     */
    get disconnected() {
      return !this.connected;
    }
    /**
     * Subscribe to open, close and packet events
     *
     * @private
     */
    subEvents() {
      if (this.subs)
        return;
      const io = this.io;
      this.subs = [
        on(io, "open", this.onopen.bind(this)),
        on(io, "packet", this.onpacket.bind(this)),
        on(io, "error", this.onerror.bind(this)),
        on(io, "close", this.onclose.bind(this))
      ];
    }
    /**
     * Whether the Socket will try to reconnect when its Manager connects or reconnects.
     *
     * @example
     * const socket = io();
     *
     * console.log(socket.active); // true
     *
     * socket.on("disconnect", (reason) => {
     *   if (reason === "io server disconnect") {
     *     // the disconnection was initiated by the server, you need to manually reconnect
     *     console.log(socket.active); // false
     *   }
     *   // else the socket will automatically try to reconnect
     *   console.log(socket.active); // true
     * });
     */
    get active() {
      return !!this.subs;
    }
    /**
     * "Opens" the socket.
     *
     * @example
     * const socket = io({
     *   autoConnect: false
     * });
     *
     * socket.connect();
     */
    connect() {
      if (this.connected)
        return this;
      this.subEvents();
      if (!this.io["_reconnecting"])
        this.io.open();
      if ("open" === this.io._readyState)
        this.onopen();
      return this;
    }
    /**
     * Alias for {@link connect()}.
     */
    open() {
      return this.connect();
    }
    /**
     * Sends a `message` event.
     *
     * This method mimics the WebSocket.send() method.
     *
     * @see https://developer.mozilla.org/en-US/docs/Web/API/WebSocket/send
     *
     * @example
     * socket.send("hello");
     *
     * // this is equivalent to
     * socket.emit("message", "hello");
     *
     * @return self
     */
    send(...args) {
      args.unshift("message");
      this.emit.apply(this, args);
      return this;
    }
    /**
     * Override `emit`.
     * If the event is in `events`, it's emitted normally.
     *
     * @example
     * socket.emit("hello", "world");
     *
     * // all serializable datastructures are supported (no need to call JSON.stringify)
     * socket.emit("hello", 1, "2", { 3: ["4"], 5: Uint8Array.from([6]) });
     *
     * // with an acknowledgement from the server
     * socket.emit("hello", "world", (val) => {
     *   // ...
     * });
     *
     * @return self
     */
    emit(ev, ...args) {
      var _a, _b, _c;
      if (RESERVED_EVENTS2.hasOwnProperty(ev)) {
        throw new Error('"' + ev.toString() + '" is a reserved event name');
      }
      args.unshift(ev);
      if (this._opts.retries && !this.flags.fromQueue && !this.flags.volatile) {
        this._addToQueue(args);
        return this;
      }
      const packet = {
        type: PacketType.EVENT,
        data: args
      };
      packet.options = {};
      packet.options.compress = this.flags.compress !== false;
      if ("function" === typeof args[args.length - 1]) {
        const id = this.ids++;
        const ack = args.pop();
        this._registerAckCallback(id, ack);
        packet.id = id;
      }
      const isTransportWritable = (_b = (_a = this.io.engine) === null || _a === void 0 ? void 0 : _a.transport) === null || _b === void 0 ? void 0 : _b.writable;
      const isConnected = this.connected && !((_c = this.io.engine) === null || _c === void 0 ? void 0 : _c._hasPingExpired());
      const discardPacket = this.flags.volatile && !isTransportWritable;
      if (discardPacket) {
      } else if (isConnected) {
        this.notifyOutgoingListeners(packet);
        this.packet(packet);
      } else {
        this.sendBuffer.push(packet);
      }
      this.flags = {};
      return this;
    }
    /**
     * @private
     */
    _registerAckCallback(id, ack) {
      var _a;
      const timeout = (_a = this.flags.timeout) !== null && _a !== void 0 ? _a : this._opts.ackTimeout;
      if (timeout === void 0) {
        this.acks[id] = ack;
        return;
      }
      const timer = this.io.setTimeoutFn(() => {
        delete this.acks[id];
        for (let i = 0; i < this.sendBuffer.length; i++) {
          if (this.sendBuffer[i].id === id) {
            this.sendBuffer.splice(i, 1);
          }
        }
        ack.call(this, new Error("operation has timed out"));
      }, timeout);
      const fn = (...args) => {
        this.io.clearTimeoutFn(timer);
        ack.apply(this, args);
      };
      fn.withError = true;
      this.acks[id] = fn;
    }
    /**
     * Emits an event and waits for an acknowledgement
     *
     * @example
     * // without timeout
     * const response = await socket.emitWithAck("hello", "world");
     *
     * // with a specific timeout
     * try {
     *   const response = await socket.timeout(1000).emitWithAck("hello", "world");
     * } catch (err) {
     *   // the server did not acknowledge the event in the given delay
     * }
     *
     * @return a Promise that will be fulfilled when the server acknowledges the event
     */
    emitWithAck(ev, ...args) {
      return new Promise((resolve, reject) => {
        const fn = (arg1, arg2) => {
          return arg1 ? reject(arg1) : resolve(arg2);
        };
        fn.withError = true;
        args.push(fn);
        this.emit(ev, ...args);
      });
    }
    /**
     * Add the packet to the queue.
     * @param args
     * @private
     */
    _addToQueue(args) {
      let ack;
      if (typeof args[args.length - 1] === "function") {
        ack = args.pop();
      }
      const packet = {
        id: this._queueSeq++,
        tryCount: 0,
        pending: false,
        args,
        flags: Object.assign({ fromQueue: true }, this.flags)
      };
      args.push((err, ...responseArgs) => {
        if (packet !== this._queue[0]) {
        }
        const hasError = err !== null;
        if (hasError) {
          if (packet.tryCount > this._opts.retries) {
            this._queue.shift();
            if (ack) {
              ack(err);
            }
          }
        } else {
          this._queue.shift();
          if (ack) {
            ack(null, ...responseArgs);
          }
        }
        packet.pending = false;
        return this._drainQueue();
      });
      this._queue.push(packet);
      this._drainQueue();
    }
    /**
     * Send the first packet of the queue, and wait for an acknowledgement from the server.
     * @param force - whether to resend a packet that has not been acknowledged yet
     *
     * @private
     */
    _drainQueue(force = false) {
      if (!this.connected || this._queue.length === 0) {
        return;
      }
      const packet = this._queue[0];
      if (packet.pending && !force) {
        return;
      }
      packet.pending = true;
      packet.tryCount++;
      this.flags = packet.flags;
      this.emit.apply(this, packet.args);
    }
    /**
     * Sends a packet.
     *
     * @param packet
     * @private
     */
    packet(packet) {
      packet.nsp = this.nsp;
      this.io._packet(packet);
    }
    /**
     * Called upon engine `open`.
     *
     * @private
     */
    onopen() {
      if (typeof this.auth == "function") {
        this.auth((data) => {
          this._sendConnectPacket(data);
        });
      } else {
        this._sendConnectPacket(this.auth);
      }
    }
    /**
     * Sends a CONNECT packet to initiate the Socket.IO session.
     *
     * @param data
     * @private
     */
    _sendConnectPacket(data) {
      this.packet({
        type: PacketType.CONNECT,
        data: this._pid ? Object.assign({ pid: this._pid, offset: this._lastOffset }, data) : data
      });
    }
    /**
     * Called upon engine or manager `error`.
     *
     * @param err
     * @private
     */
    onerror(err) {
      if (!this.connected) {
        this.emitReserved("connect_error", err);
      }
    }
    /**
     * Called upon engine `close`.
     *
     * @param reason
     * @param description
     * @private
     */
    onclose(reason, description) {
      this.connected = false;
      delete this.id;
      this.emitReserved("disconnect", reason, description);
      this._clearAcks();
    }
    /**
     * Clears the acknowledgement handlers upon disconnection, since the client will never receive an acknowledgement from
     * the server.
     *
     * @private
     */
    _clearAcks() {
      Object.keys(this.acks).forEach((id) => {
        const isBuffered = this.sendBuffer.some((packet) => String(packet.id) === id);
        if (!isBuffered) {
          const ack = this.acks[id];
          delete this.acks[id];
          if (ack.withError) {
            ack.call(this, new Error("socket has been disconnected"));
          }
        }
      });
    }
    /**
     * Called with socket packet.
     *
     * @param packet
     * @private
     */
    onpacket(packet) {
      const sameNamespace = packet.nsp === this.nsp;
      if (!sameNamespace)
        return;
      switch (packet.type) {
        case PacketType.CONNECT:
          if (packet.data && packet.data.sid) {
            this.onconnect(packet.data.sid, packet.data.pid);
          } else {
            this.emitReserved("connect_error", new Error("It seems you are trying to reach a Socket.IO server in v2.x with a v3.x client, but they are not compatible (more information here: https://socket.io/docs/v3/migrating-from-2-x-to-3-0/)"));
          }
          break;
        case PacketType.EVENT:
        case PacketType.BINARY_EVENT:
          this.onevent(packet);
          break;
        case PacketType.ACK:
        case PacketType.BINARY_ACK:
          this.onack(packet);
          break;
        case PacketType.DISCONNECT:
          this.ondisconnect();
          break;
        case PacketType.CONNECT_ERROR:
          this.destroy();
          const err = new Error(packet.data.message);
          err.data = packet.data.data;
          this.emitReserved("connect_error", err);
          break;
      }
    }
    /**
     * Called upon a server event.
     *
     * @param packet
     * @private
     */
    onevent(packet) {
      const args = packet.data || [];
      if (null != packet.id) {
        args.push(this.ack(packet.id));
      }
      if (this.connected) {
        this.emitEvent(args);
      } else {
        this.receiveBuffer.push(Object.freeze(args));
      }
    }
    emitEvent(args) {
      if (this._anyListeners && this._anyListeners.length) {
        const listeners = this._anyListeners.slice();
        for (const listener of listeners) {
          listener.apply(this, args);
        }
      }
      super.emit.apply(this, args);
      if (this._pid && args.length && typeof args[args.length - 1] === "string") {
        this._lastOffset = args[args.length - 1];
      }
    }
    /**
     * Produces an ack callback to emit with an event.
     *
     * @private
     */
    ack(id) {
      const self2 = this;
      let sent = false;
      return function(...args) {
        if (sent)
          return;
        sent = true;
        self2.packet({
          type: PacketType.ACK,
          id,
          data: args
        });
      };
    }
    /**
     * Called upon a server acknowledgement.
     *
     * @param packet
     * @private
     */
    onack(packet) {
      const ack = this.acks[packet.id];
      if (typeof ack !== "function") {
        return;
      }
      delete this.acks[packet.id];
      if (ack.withError) {
        packet.data.unshift(null);
      }
      ack.apply(this, packet.data);
    }
    /**
     * Called upon server connect.
     *
     * @private
     */
    onconnect(id, pid) {
      this.id = id;
      this.recovered = pid && this._pid === pid;
      this._pid = pid;
      this.connected = true;
      this.emitBuffered();
      this._drainQueue(true);
      this.emitReserved("connect");
    }
    /**
     * Emit buffered events (received and emitted).
     *
     * @private
     */
    emitBuffered() {
      this.receiveBuffer.forEach((args) => this.emitEvent(args));
      this.receiveBuffer = [];
      this.sendBuffer.forEach((packet) => {
        this.notifyOutgoingListeners(packet);
        this.packet(packet);
      });
      this.sendBuffer = [];
    }
    /**
     * Called upon server disconnect.
     *
     * @private
     */
    ondisconnect() {
      this.destroy();
      this.onclose("io server disconnect");
    }
    /**
     * Called upon forced client/server side disconnections,
     * this method ensures the manager stops tracking us and
     * that reconnections don't get triggered for this.
     *
     * @private
     */
    destroy() {
      if (this.subs) {
        this.subs.forEach((subDestroy) => subDestroy());
        this.subs = void 0;
      }
      this.io["_destroy"](this);
    }
    /**
     * Disconnects the socket manually. In that case, the socket will not try to reconnect.
     *
     * If this is the last active Socket instance of the {@link Manager}, the low-level connection will be closed.
     *
     * @example
     * const socket = io();
     *
     * socket.on("disconnect", (reason) => {
     *   // console.log(reason); prints "io client disconnect"
     * });
     *
     * socket.disconnect();
     *
     * @return self
     */
    disconnect() {
      if (this.connected) {
        this.packet({ type: PacketType.DISCONNECT });
      }
      this.destroy();
      if (this.connected) {
        this.onclose("io client disconnect");
      }
      return this;
    }
    /**
     * Alias for {@link disconnect()}.
     *
     * @return self
     */
    close() {
      return this.disconnect();
    }
    /**
     * Sets the compress flag.
     *
     * @example
     * socket.compress(false).emit("hello");
     *
     * @param compress - if `true`, compresses the sending data
     * @return self
     */
    compress(compress) {
      this.flags.compress = compress;
      return this;
    }
    /**
     * Sets a modifier for a subsequent event emission that the event message will be dropped when this socket is not
     * ready to send messages.
     *
     * @example
     * socket.volatile.emit("hello"); // the server may or may not receive it
     *
     * @returns self
     */
    get volatile() {
      this.flags.volatile = true;
      return this;
    }
    /**
     * Sets a modifier for a subsequent event emission that the callback will be called with an error when the
     * given number of milliseconds have elapsed without an acknowledgement from the server:
     *
     * @example
     * socket.timeout(5000).emit("my-event", (err) => {
     *   if (err) {
     *     // the server did not acknowledge the event in the given delay
     *   }
     * });
     *
     * @returns self
     */
    timeout(timeout) {
      this.flags.timeout = timeout;
      return this;
    }
    /**
     * Adds a listener that will be fired when any event is emitted. The event name is passed as the first argument to the
     * callback.
     *
     * @example
     * socket.onAny((event, ...args) => {
     *   console.log(`got ${event}`);
     * });
     *
     * @param listener
     */
    onAny(listener) {
      this._anyListeners = this._anyListeners || [];
      this._anyListeners.push(listener);
      return this;
    }
    /**
     * Adds a listener that will be fired when any event is emitted. The event name is passed as the first argument to the
     * callback. The listener is added to the beginning of the listeners array.
     *
     * @example
     * socket.prependAny((event, ...args) => {
     *   console.log(`got event ${event}`);
     * });
     *
     * @param listener
     */
    prependAny(listener) {
      this._anyListeners = this._anyListeners || [];
      this._anyListeners.unshift(listener);
      return this;
    }
    /**
     * Removes the listener that will be fired when any event is emitted.
     *
     * @example
     * const catchAllListener = (event, ...args) => {
     *   console.log(`got event ${event}`);
     * }
     *
     * socket.onAny(catchAllListener);
     *
     * // remove a specific listener
     * socket.offAny(catchAllListener);
     *
     * // or remove all listeners
     * socket.offAny();
     *
     * @param listener
     */
    offAny(listener) {
      if (!this._anyListeners) {
        return this;
      }
      if (listener) {
        const listeners = this._anyListeners;
        for (let i = 0; i < listeners.length; i++) {
          if (listener === listeners[i]) {
            listeners.splice(i, 1);
            return this;
          }
        }
      } else {
        this._anyListeners = [];
      }
      return this;
    }
    /**
     * Returns an array of listeners that are listening for any event that is specified. This array can be manipulated,
     * e.g. to remove listeners.
     */
    listenersAny() {
      return this._anyListeners || [];
    }
    /**
     * Adds a listener that will be fired when any event is emitted. The event name is passed as the first argument to the
     * callback.
     *
     * Note: acknowledgements sent to the server are not included.
     *
     * @example
     * socket.onAnyOutgoing((event, ...args) => {
     *   console.log(`sent event ${event}`);
     * });
     *
     * @param listener
     */
    onAnyOutgoing(listener) {
      this._anyOutgoingListeners = this._anyOutgoingListeners || [];
      this._anyOutgoingListeners.push(listener);
      return this;
    }
    /**
     * Adds a listener that will be fired when any event is emitted. The event name is passed as the first argument to the
     * callback. The listener is added to the beginning of the listeners array.
     *
     * Note: acknowledgements sent to the server are not included.
     *
     * @example
     * socket.prependAnyOutgoing((event, ...args) => {
     *   console.log(`sent event ${event}`);
     * });
     *
     * @param listener
     */
    prependAnyOutgoing(listener) {
      this._anyOutgoingListeners = this._anyOutgoingListeners || [];
      this._anyOutgoingListeners.unshift(listener);
      return this;
    }
    /**
     * Removes the listener that will be fired when any event is emitted.
     *
     * @example
     * const catchAllListener = (event, ...args) => {
     *   console.log(`sent event ${event}`);
     * }
     *
     * socket.onAnyOutgoing(catchAllListener);
     *
     * // remove a specific listener
     * socket.offAnyOutgoing(catchAllListener);
     *
     * // or remove all listeners
     * socket.offAnyOutgoing();
     *
     * @param [listener] - the catch-all listener (optional)
     */
    offAnyOutgoing(listener) {
      if (!this._anyOutgoingListeners) {
        return this;
      }
      if (listener) {
        const listeners = this._anyOutgoingListeners;
        for (let i = 0; i < listeners.length; i++) {
          if (listener === listeners[i]) {
            listeners.splice(i, 1);
            return this;
          }
        }
      } else {
        this._anyOutgoingListeners = [];
      }
      return this;
    }
    /**
     * Returns an array of listeners that are listening for any event that is specified. This array can be manipulated,
     * e.g. to remove listeners.
     */
    listenersAnyOutgoing() {
      return this._anyOutgoingListeners || [];
    }
    /**
     * Notify the listeners for each packet sent
     *
     * @param packet
     *
     * @private
     */
    notifyOutgoingListeners(packet) {
      if (this._anyOutgoingListeners && this._anyOutgoingListeners.length) {
        const listeners = this._anyOutgoingListeners.slice();
        for (const listener of listeners) {
          listener.apply(this, packet.data);
        }
      }
    }
  };

  // node_modules/socket.io-client/build/esm/contrib/backo2.js
  function Backoff(opts) {
    opts = opts || {};
    this.ms = opts.min || 100;
    this.max = opts.max || 1e4;
    this.factor = opts.factor || 2;
    this.jitter = opts.jitter > 0 && opts.jitter <= 1 ? opts.jitter : 0;
    this.attempts = 0;
  }
  Backoff.prototype.duration = function() {
    var ms = this.ms * Math.pow(this.factor, this.attempts++);
    if (this.jitter) {
      var rand = Math.random();
      var deviation = Math.floor(rand * this.jitter * ms);
      ms = (Math.floor(rand * 10) & 1) == 0 ? ms - deviation : ms + deviation;
    }
    return Math.min(ms, this.max) | 0;
  };
  Backoff.prototype.reset = function() {
    this.attempts = 0;
  };
  Backoff.prototype.setMin = function(min) {
    this.ms = min;
  };
  Backoff.prototype.setMax = function(max) {
    this.max = max;
  };
  Backoff.prototype.setJitter = function(jitter) {
    this.jitter = jitter;
  };

  // node_modules/socket.io-client/build/esm/manager.js
  var Manager = class extends Emitter {
    constructor(uri, opts) {
      var _a;
      super();
      this.nsps = {};
      this.subs = [];
      if (uri && "object" === typeof uri) {
        opts = uri;
        uri = void 0;
      }
      opts = opts || {};
      opts.path = opts.path || "/socket.io";
      this.opts = opts;
      installTimerFunctions(this, opts);
      this.reconnection(opts.reconnection !== false);
      this.reconnectionAttempts(opts.reconnectionAttempts || Infinity);
      this.reconnectionDelay(opts.reconnectionDelay || 1e3);
      this.reconnectionDelayMax(opts.reconnectionDelayMax || 5e3);
      this.randomizationFactor((_a = opts.randomizationFactor) !== null && _a !== void 0 ? _a : 0.5);
      this.backoff = new Backoff({
        min: this.reconnectionDelay(),
        max: this.reconnectionDelayMax(),
        jitter: this.randomizationFactor()
      });
      this.timeout(null == opts.timeout ? 2e4 : opts.timeout);
      this._readyState = "closed";
      this.uri = uri;
      const _parser = opts.parser || esm_exports;
      this.encoder = new _parser.Encoder();
      this.decoder = new _parser.Decoder();
      this._autoConnect = opts.autoConnect !== false;
      if (this._autoConnect)
        this.open();
    }
    reconnection(v) {
      if (!arguments.length)
        return this._reconnection;
      this._reconnection = !!v;
      if (!v) {
        this.skipReconnect = true;
      }
      return this;
    }
    reconnectionAttempts(v) {
      if (v === void 0)
        return this._reconnectionAttempts;
      this._reconnectionAttempts = v;
      return this;
    }
    reconnectionDelay(v) {
      var _a;
      if (v === void 0)
        return this._reconnectionDelay;
      this._reconnectionDelay = v;
      (_a = this.backoff) === null || _a === void 0 ? void 0 : _a.setMin(v);
      return this;
    }
    randomizationFactor(v) {
      var _a;
      if (v === void 0)
        return this._randomizationFactor;
      this._randomizationFactor = v;
      (_a = this.backoff) === null || _a === void 0 ? void 0 : _a.setJitter(v);
      return this;
    }
    reconnectionDelayMax(v) {
      var _a;
      if (v === void 0)
        return this._reconnectionDelayMax;
      this._reconnectionDelayMax = v;
      (_a = this.backoff) === null || _a === void 0 ? void 0 : _a.setMax(v);
      return this;
    }
    timeout(v) {
      if (!arguments.length)
        return this._timeout;
      this._timeout = v;
      return this;
    }
    /**
     * Starts trying to reconnect if reconnection is enabled and we have not
     * started reconnecting yet
     *
     * @private
     */
    maybeReconnectOnOpen() {
      if (!this._reconnecting && this._reconnection && this.backoff.attempts === 0) {
        this.reconnect();
      }
    }
    /**
     * Sets the current transport `socket`.
     *
     * @param {Function} fn - optional, callback
     * @return self
     * @public
     */
    open(fn) {
      if (~this._readyState.indexOf("open"))
        return this;
      this.engine = new Socket(this.uri, this.opts);
      const socket = this.engine;
      const self2 = this;
      this._readyState = "opening";
      this.skipReconnect = false;
      const openSubDestroy = on(socket, "open", function() {
        self2.onopen();
        fn && fn();
      });
      const onError = (err) => {
        this.cleanup();
        this._readyState = "closed";
        this.emitReserved("error", err);
        if (fn) {
          fn(err);
        } else {
          this.maybeReconnectOnOpen();
        }
      };
      const errorSub = on(socket, "error", onError);
      if (false !== this._timeout) {
        const timeout = this._timeout;
        const timer = this.setTimeoutFn(() => {
          openSubDestroy();
          onError(new Error("timeout"));
          socket.close();
        }, timeout);
        if (this.opts.autoUnref) {
          timer.unref();
        }
        this.subs.push(() => {
          this.clearTimeoutFn(timer);
        });
      }
      this.subs.push(openSubDestroy);
      this.subs.push(errorSub);
      return this;
    }
    /**
     * Alias for open()
     *
     * @return self
     * @public
     */
    connect(fn) {
      return this.open(fn);
    }
    /**
     * Called upon transport open.
     *
     * @private
     */
    onopen() {
      this.cleanup();
      this._readyState = "open";
      this.emitReserved("open");
      const socket = this.engine;
      this.subs.push(
        on(socket, "ping", this.onping.bind(this)),
        on(socket, "data", this.ondata.bind(this)),
        on(socket, "error", this.onerror.bind(this)),
        on(socket, "close", this.onclose.bind(this)),
        // @ts-ignore
        on(this.decoder, "decoded", this.ondecoded.bind(this))
      );
    }
    /**
     * Called upon a ping.
     *
     * @private
     */
    onping() {
      this.emitReserved("ping");
    }
    /**
     * Called with data.
     *
     * @private
     */
    ondata(data) {
      try {
        this.decoder.add(data);
      } catch (e) {
        this.onclose("parse error", e);
      }
    }
    /**
     * Called when parser fully decodes a packet.
     *
     * @private
     */
    ondecoded(packet) {
      nextTick(() => {
        this.emitReserved("packet", packet);
      }, this.setTimeoutFn);
    }
    /**
     * Called upon socket error.
     *
     * @private
     */
    onerror(err) {
      this.emitReserved("error", err);
    }
    /**
     * Creates a new socket for the given `nsp`.
     *
     * @return {Socket}
     * @public
     */
    socket(nsp, opts) {
      let socket = this.nsps[nsp];
      if (!socket) {
        socket = new Socket2(this, nsp, opts);
        this.nsps[nsp] = socket;
      } else if (this._autoConnect && !socket.active) {
        socket.connect();
      }
      return socket;
    }
    /**
     * Called upon a socket close.
     *
     * @param socket
     * @private
     */
    _destroy(socket) {
      const nsps = Object.keys(this.nsps);
      for (const nsp of nsps) {
        const socket2 = this.nsps[nsp];
        if (socket2.active) {
          return;
        }
      }
      this._close();
    }
    /**
     * Writes a packet.
     *
     * @param packet
     * @private
     */
    _packet(packet) {
      const encodedPackets = this.encoder.encode(packet);
      for (let i = 0; i < encodedPackets.length; i++) {
        this.engine.write(encodedPackets[i], packet.options);
      }
    }
    /**
     * Clean up transport subscriptions and packet buffer.
     *
     * @private
     */
    cleanup() {
      this.subs.forEach((subDestroy) => subDestroy());
      this.subs.length = 0;
      this.decoder.destroy();
    }
    /**
     * Close the current socket.
     *
     * @private
     */
    _close() {
      this.skipReconnect = true;
      this._reconnecting = false;
      this.onclose("forced close");
    }
    /**
     * Alias for close()
     *
     * @private
     */
    disconnect() {
      return this._close();
    }
    /**
     * Called when:
     *
     * - the low-level engine is closed
     * - the parser encountered a badly formatted packet
     * - all sockets are disconnected
     *
     * @private
     */
    onclose(reason, description) {
      var _a;
      this.cleanup();
      (_a = this.engine) === null || _a === void 0 ? void 0 : _a.close();
      this.backoff.reset();
      this._readyState = "closed";
      this.emitReserved("close", reason, description);
      if (this._reconnection && !this.skipReconnect) {
        this.reconnect();
      }
    }
    /**
     * Attempt a reconnection.
     *
     * @private
     */
    reconnect() {
      if (this._reconnecting || this.skipReconnect)
        return this;
      const self2 = this;
      if (this.backoff.attempts >= this._reconnectionAttempts) {
        this.backoff.reset();
        this.emitReserved("reconnect_failed");
        this._reconnecting = false;
      } else {
        const delay = this.backoff.duration();
        this._reconnecting = true;
        const timer = this.setTimeoutFn(() => {
          if (self2.skipReconnect)
            return;
          this.emitReserved("reconnect_attempt", self2.backoff.attempts);
          if (self2.skipReconnect)
            return;
          self2.open((err) => {
            if (err) {
              self2._reconnecting = false;
              self2.reconnect();
              this.emitReserved("reconnect_error", err);
            } else {
              self2.onreconnect();
            }
          });
        }, delay);
        if (this.opts.autoUnref) {
          timer.unref();
        }
        this.subs.push(() => {
          this.clearTimeoutFn(timer);
        });
      }
    }
    /**
     * Called upon successful reconnect.
     *
     * @private
     */
    onreconnect() {
      const attempt = this.backoff.attempts;
      this._reconnecting = false;
      this.backoff.reset();
      this.emitReserved("reconnect", attempt);
    }
  };

  // node_modules/socket.io-client/build/esm/index.js
  var cache = {};
  function lookup2(uri, opts) {
    if (typeof uri === "object") {
      opts = uri;
      uri = void 0;
    }
    opts = opts || {};
    const parsed = url(uri, opts.path || "/socket.io");
    const source = parsed.source;
    const id = parsed.id;
    const path = parsed.path;
    const sameNamespace = cache[id] && path in cache[id]["nsps"];
    const newConnection = opts.forceNew || opts["force new connection"] || false === opts.multiplex || sameNamespace;
    let io;
    if (newConnection) {
      io = new Manager(source, opts);
    } else {
      if (!cache[id]) {
        cache[id] = new Manager(source, opts);
      }
      io = cache[id];
    }
    if (parsed.query && !opts.query) {
      opts.query = parsed.queryKey;
    }
    return io.socket(parsed.path, opts);
  }
  Object.assign(lookup2, {
    Manager,
    Socket: Socket2,
    io: lookup2,
    connect: lookup2
  });

  // client/src/network/OfflineLocalServer.ts
  /* =====================================================================
   * 离线 APK 版：把原来的 socket.io 联机层整个换成「本机世界模拟」。
   * 服务器上那条 SnakeServer / BotAI 的逻辑搬到这里，跑在 APK 的 WebView 里。
   *
   * 【所有真人匹配全部改成 AI 机器人】
   *   场上除玩家自己外，全部是本地机器人；没有别的真人、没有房间、没有网络。
   *   机器人沿用服务端 BotAI 的避障 / 找食物 / 游走规则（已温和削弱）。
   *
   * 对渲染层保持完全一样的接口：
   *   connect / joinGame / sendInput / respawn / disconnect
   *   onJoined / onGameState / onDied / onLeaderboard / onNet / onPowerUp
   * 所以 snake/game.js 里 Game / Renderer / Input / HUD 一行都不用改。
   * ===================================================================== */
  /* 机器人昵称：全新一组，与《奶娃传》角色、与人名名单都无关，
 * 只是本机 AI 的代号，随便叫的。要改只改这一行。 */
  var BOT_NAMES = ['青团', '麻薯', '阿橘', '芝麻', '锅贴', '汤圆', '年糕', '花卷'];
  var SKIN_COLORS_LOCAL = null;   // 用 game.js 后面定义的 SKIN_COLORS，延迟取
  var SKIN_PATTERNS_LOCAL = ['solid', 'gradient', 'striped', 'dotted'];
  var CFG = {
    W: 3000, H: 3000, TICK_MS: 1000 / 30,
    SPEED: 6, BOOST_MUL: 2, SEG_R: 12, SPACING: 8,
    FOOD_N: 130, BOT_N: 6, BOT_DECISION_MS: 130, RESPAWN_MS: 3000,
    HEAD_R: 15, INIT_LEN: 10
  };

  function rndId() { return Math.random().toString(36).slice(2, 12); }
  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
  function wrap(v, max) { return (v % max + max) % max; }

  /* ---- 机器人决策：避障 → 找食物 → 游走（不冲刺，反应钝） ---- */
  var OfflineBot = class {
    constructor(snake) {
      this.snake = snake;
      this.dir = snake.direction;
      this.lastAt = 0;
      this.wanderAt = 0;
      this.wanderDir = snake.direction;
      this.DANGER = 150; this.FOOD_R = 340; this.WALL = 200;
    }
    norm(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }
    smooth(cur, target) { return cur + this.norm(target - cur) * 0.35; }
    danger(head, snakes) {
      let best = null, bd = Infinity;
      for (const s of snakes.values()) {
        if (s.id === this.snake.id || !s.isAlive) continue;
        const segs = s.segments;
        for (let i = 0; i < Math.min(segs.length, 24); i++) {
          const d = dist(head, segs[i].position);
          if (d < this.DANGER && d < bd) { bd = d; best = segs[i].position; }
        }
      }
      if (!best) return null;
      return Math.atan2(head.y - best.y, head.x - best.x) + (Math.random() - 0.5) * 0.5;
    }
    food(head, foods) {
      let best = null, score = -Infinity;
      for (const f of foods.values()) {
        const d = dist(head, { x: f.position.x, y: f.position.y });
        if (d > this.FOOD_R) continue;
        const s = f.value / (d + 1) * 100;
        if (s > score) { score = s; best = f.position; }
      }
      return best;
    }
    /* 拦截：把玩家头部前方一点当目标，制造压迫感（本机 AI 加强） */
    hunt(head, snakes) {
      const p = snakes.get('local_player');
      if (!p || !p.isAlive || !p.segments || !p.segments.length) return null;
      const h = p.segments[0].position;
      const lead = 90;
      return { x: wrap(h.x + Math.cos(p.direction) * lead, CFG.W),
               y: wrap(h.y + Math.sin(p.direction) * lead, CFG.H) };
    }
    update(now, snakes, foods) {
      if (now - this.lastAt < CFG.BOT_DECISION_MS) return { direction: this.dir, boost: false };
      this.lastAt = now;
      if (!this.snake.isAlive || !this.snake.segments.length) return { direction: this.dir, boost: false };
      const head = this.snake.segments[0].position;
      const d = this.danger(head, snakes);
      if (d !== null) { this.dir = d; return { direction: this.dir, boost: false }; }
      // 一部分机器人专门拦玩家头前方，摁着玩家折腾
      if (Math.random() < 0.32) {
        const hp = this.hunt(head, snakes);
        if (hp) {
          const t = Math.atan2(hp.y - head.y, hp.x - head.x);
          this.dir = this.smooth(this.dir, t);
          return { direction: this.dir, boost: Math.random() < 0.25 };
        }
      }
      // 只留 10% 随便逛，其余时间死盯食物（AI 加强）
      const target = Math.random() < 0.10 ? null : this.food(head, foods);
      if (target) {
        const t = Math.atan2(target.y - head.y, target.x - head.x);
        this.dir = this.smooth(this.dir, t);
        return { direction: this.dir, boost: Math.random() < 0.18 };
      }
      if (now - this.wanderAt > 2000 + Math.random() * 3000) {
        this.wanderDir += (Math.random() - 0.5) * Math.PI * 0.5;
        this.wanderAt = now;
      }
      let dir = this.wanderDir + (Math.random() - 0.5) * 0.26;
      if (head.x < this.WALL) dir = this.smooth(dir, 0);
      else if (head.x > CFG.W - this.WALL) dir = this.smooth(dir, Math.PI);
      if (head.y < this.WALL) dir = this.smooth(dir, Math.PI / 2);
      else if (head.y > CFG.H - this.WALL) dir = this.smooth(dir, -Math.PI / 2);
      this.dir = dir;
      return { direction: dir, boost: false };
    }
  };

  var OfflineLocalServer = class {
    constructor() {
      this.onGameState = null; this.onLeaderboard = null; this.onJoined = null;
      this.onDied = null; this.onPowerUp = null; this.onNet = null;
      this.players = new Map();
      this.foods = new Map();
      this.powerUps = new Map();
      this.bots = new Map();
      this.activePowerUps = new Map();
      this.worldSize = { width: CFG.W, height: CFG.H };
      this.playerId = 'local_player';
      this.input = { direction: 0, boost: false };
      this.timer = null;
      this.tick = 0;
      this.deadNotified = false;
      this.lastLbAt = 0;
      this.name = '玩家';
      this.skin = null;
      this.running = false;
    }

    /* ---- 与 SocketClient 完全一致的对外方法 ---- */
    async connect(_url) {
      this.onNet?.({ transport: 'OFFLINE', rtt: 0 });
      return Promise.resolve();
    }
    isConnected() { return this.running; }
    joinGame(name, skin) {
      this.name = String(name || '玩家').slice(0, 15);
      this.skin = skin || null;
      this.reset();
      this.onJoined?.({ playerId: this.playerId, worldSize: this.worldSize });
      this.broadcast();
    }
    respawn(name, skin) {
      this.name = String(name || '玩家').slice(0, 15);
      this.skin = skin || this.skin;
      this.reset();
      this.onJoined?.({ playerId: this.playerId, worldSize: this.worldSize });
      this.broadcast();
    }
    sendInput(direction, isBoosting) {
      this.input.direction = Number.isFinite(direction) ? direction : this.input.direction;
      this.input.boost = !!isBoosting;
    }
    disconnect() {
      if (this.timer) { clearInterval(this.timer); this.timer = null; }
      this.running = false;
    }

    /* ---- 世界初始化 ---- */
    reset() {
      this.players.clear(); this.foods.clear(); this.powerUps.clear();
      this.bots.clear(); this.activePowerUps.clear();
      this.tick = 0; this.deadNotified = false;
      this.addSnake(this.playerId, this.name, false, this.skin);
      for (let i = 0; i < CFG.BOT_N; i++) {
        const id = 'bot_' + rndId();
        const nm = BOT_NAMES[i % BOT_NAMES.length] + (i >= BOT_NAMES.length ? i : '');
        const s = this.addSnake(id, nm, true, null);
        this.bots.set(id, new OfflineBot(s));
      }
      for (let i = 0; i < CFG.FOOD_N; i++) this.spawnFood();
      if (!this.running) {
        this.running = true;
        this.timer = setInterval(() => this.step(), CFG.TICK_MS);
      }
    }
    randPos(margin) {
      margin = margin || 200;
      return { x: margin + Math.random() * (CFG.W - margin * 2), y: margin + Math.random() * (CFG.H - margin * 2) };
    }
    color(i) {
      if (!SKIN_COLORS_LOCAL && typeof SKIN_COLORS !== 'undefined') SKIN_COLORS_LOCAL = SKIN_COLORS;
      const list = SKIN_COLORS_LOCAL || [{ primary: { r: 80, g: 220, b: 160 }, secondary: { r: 40, g: 130, b: 100 } }];
      return list[i % list.length];
    }
    addSnake(id, name, isBot, skin) {
      const p = this.randPos();
      const direction = Math.random() * Math.PI * 2;
      const segs = [];
      for (let i = 0; i < CFG.INIT_LEN; i++) {
        segs.push({
          position: { x: wrap(p.x - Math.cos(direction) * i * CFG.SPACING, CFG.W),
                      y: wrap(p.y - Math.sin(direction) * i * CFG.SPACING, CFG.H) },
          radius: CFG.SEG_R
        });
      }
      const c = skin && skin.color ? skin.color : this.color(Math.floor(Math.random() * 10)).primary;
      const c2 = this.color(Math.floor(Math.random() * 10)).secondary || c;
      const s = {
        id: id, name: name, segments: segs, direction: direction,
        speed: CFG.SPEED, color: c, gradientColor: c2, score: 0,
        isAlive: true, isBoosting: false, isBot: isBot,
        skin: skin || { name: '绿', primary: c, secondary: c2, pattern: 'solid', colorIndex: 0 },
        activePowerUps: []
      };
      this.players.set(id, s);
      return s;
    }
    spawnFood(pos, value, type) {
      const id = rndId();
      const f = {
        id: id, position: pos ? { x: pos.x, y: pos.y } : this.randPos(60),
        radius: 5 + Math.random() * 7,
        color: { r: 120 + Math.random() * 135, g: 120 + Math.random() * 135, b: 120 + Math.random() * 135 },
        value: value || (1 + Math.floor(Math.random() * 5)),
        type: type || 'normal'
      };
      this.foods.set(id, f);
    }
    spawnPowerUp() {
      if (this.powerUps.size >= 4) return;
      const types = ['shield', 'speed', 'magnet', 'slow_others'];
      const id = rndId();
      this.powerUps.set(id, {
        id: id, position: this.randPos(200), radius: 20,
        type: types[Math.floor(Math.random() * types.length)],
        duration: 6000
      });
    }

    /* ---- 每 tick ---- */
    step() {
      if (!this.running) return;
      this.tick++;
      const now = Date.now();
      for (const [id, s] of this.players) {
        if (!s.isAlive) continue;
        let dir, boost;
        if (id === this.playerId) {
          dir = this.input.direction; boost = this.input.boost;
        } else {
          const bot = this.bots.get(id);
          const d = bot ? bot.update(now, this.players, this.foods) : { direction: s.direction, boost: false };
          dir = d.direction; boost = !!d.boost;   // AI 加强：追击时允许短冲刺
        }
        s.direction = dir; s.isBoosting = boost;
        this.moveSnake(s, boost);
        this.eat(s);
        if (id === this.playerId) this.takePowerUp(s);
      }
      this.collisions();
      if (this.foods.size < CFG.FOOD_N) {
        for (let i = 0; i < Math.min(6, CFG.FOOD_N - this.foods.size); i++) this.spawnFood();
      }
      if (this.tick % 300 === 0) this.spawnPowerUp();
      // 机器人死了过几秒原地复活，场上永远有对手
      for (const [id, s] of this.players) {
        if (id === this.playerId || s.isAlive) continue;
        if (!s._respawnAt) s._respawnAt = now + CFG.RESPAWN_MS;
        if (now >= s._respawnAt) {
          const p = this.randPos();
          const d = Math.random() * Math.PI * 2;
          s.segments = [];
          for (let i = 0; i < CFG.INIT_LEN; i++) {
            s.segments.push({ position: { x: wrap(p.x - Math.cos(d) * i * CFG.SPACING, CFG.W),
                                          y: wrap(p.y - Math.sin(d) * i * CFG.SPACING, CFG.H) }, radius: CFG.SEG_R });
          }
          s.direction = d; s.isAlive = true; s.score = 0; s._respawnAt = 0;
          const bot = this.bots.get(id); if (bot) { bot.dir = d; bot.snake = s; }
        }
      }
      this.broadcast();
      if (now - this.lastLbAt > 1000) {
        this.lastLbAt = now;
        this.onLeaderboard?.(this.leaderboard());
      }
    }
    moveSnake(s, boost) {
      const segs = s.segments;
      const head = segs[0];
      let speed = s.speed * (boost ? CFG.BOOST_MUL : 1);
      const powers = this.activePowerUps.get(s.id);
      if (powers) for (const p of powers) if (p.type === 'speed' && p.expiresAt > Date.now()) speed *= 1.5;
      const nx = wrap(head.position.x + Math.cos(s.direction) * speed, CFG.W);
      const ny = wrap(head.position.y + Math.sin(s.direction) * speed, CFG.H);
      // 逐节沿前节轨迹跟随（与服务端一致，头先走、身体跟上来）
      for (let i = segs.length - 1; i > 0; i--) {
        const seg = segs[i], prev = segs[i - 1];
        const dx = prev.position.x - seg.position.x, dy = prev.position.y - seg.position.y;
        const d = Math.hypot(dx, dy);
        if (d > CFG.SPACING && d < 240) {
          const r = CFG.SPACING / d;
          seg.position.x = prev.position.x - dx * r;
          seg.position.y = prev.position.y - dy * r;
        }
      }
      head.position.x = nx; head.position.y = ny;
    }
    eat(s) {
      const h = s.segments[0].position;
      const magnet = (this.activePowerUps.get(s.id) || []).some(p => p.type === 'magnet' && p.expiresAt > Date.now());
      const R = CFG.HEAD_R + (magnet ? 50 : 0);
      for (const [id, f] of this.foods) {
        const d = dist(h, f.position);
        if (magnet && d < 100) {
          f.position.x += (h.x - f.position.x) / (d || 1) * 3;
          f.position.y += (h.y - f.position.y) / (d || 1) * 3;
        }
        if (d < R + f.radius) {
          s.score += f.value;
          const last = s.segments[s.segments.length - 1];
          s.segments.push({ position: { x: last.position.x, y: last.position.y }, radius: CFG.SEG_R });
          this.foods.delete(id);
        }
      }
    }
    takePowerUp(s) {
      const h = s.segments[0].position;
      for (const [id, p] of this.powerUps) {
        if (dist(h, p.position) < CFG.HEAD_R + p.radius) {
          const arr = this.activePowerUps.get(s.id) || [];
          arr.push({ type: p.type, expiresAt: Date.now() + p.duration });
          this.activePowerUps.set(s.id, arr);
          this.powerUps.delete(id);
          this.onPowerUp?.(p);
        }
      }
    }
    collisions() {
      const all = Array.from(this.players.values());
      for (const s of all) {
        if (!s.isAlive) continue;
        if ((this.activePowerUps.get(s.id) || []).some(p => p.type === 'shield' && p.expiresAt > Date.now())) continue;
        const h = s.segments[0].position;
        for (const o of all) {
          if (o.id === s.id || !o.isAlive) continue;
          for (let i = 3; i < Math.min(o.segments.length, 48); i++) {
            const d = dist(h, o.segments[i].position);
            if (d < CFG.HEAD_R + o.segments[i].radius * 0.8) {
              s.isAlive = false;
              // 死后掉一堆食物，和原服务端一样
              for (let k = 0; k < Math.min(s.segments.length, 20); k += 2) {
                this.spawnFood(s.segments[k].position, 2, 'snake_remains');
              }
              if (s.id === this.playerId && !this.deadNotified) {
                this.deadNotified = true;
                this.onDied?.({ score: s.score, killerId: null, killerName: o.name });
              }
              break;
            }
          }
          if (!s.isAlive) break;
        }
      }
    }
    leaderboard() {
      return Array.from(this.players.values()).map(s => ({
        id: s.id, name: s.name, score: s.score, length: s.segments.length
      })).sort((a, b) => b.score - a.score).slice(0, 10);
    }
    broadcast() {
      if (!this.onGameState) return;
      this.onGameState({
        players: Array.from(this.players.entries()),
        foods: Array.from(this.foods.entries()),
        powerUps: Array.from(this.powerUps.entries()),
        worldSize: this.worldSize,
        tick: this.tick
      });
    }
  };

  // 保留同名变量，Game 里 new SocketClient() 一行都不用改
  var SocketClient = OfflineLocalServer;

  // shared/types.ts
  var SKIN_COLORS = [
    { name: "\u7EA2", primary: { r: 255, g: 59, b: 48 }, secondary: { r: 255, g: 149, b: 0 } },
    { name: "\u6A59", primary: { r: 255, g: 149, b: 0 }, secondary: { r: 255, g: 204, b: 0 } },
    { name: "\u9EC4", primary: { r: 255, g: 204, b: 0 }, secondary: { r: 255, g: 255, b: 102 } },
    { name: "\u7EFF", primary: { r: 52, g: 199, b: 89 }, secondary: { r: 102, g: 255, b: 153 } },
    { name: "\u9752", primary: { r: 0, g: 199, b: 190 }, secondary: { r: 102, g: 255, b: 255 } },
    { name: "\u84DD", primary: { r: 0, g: 122, b: 255 }, secondary: { r: 102, g: 178, b: 255 } },
    { name: "\u7D2B", primary: { r: 175, g: 82, b: 222 }, secondary: { r: 218, g: 165, b: 255 } },
    { name: "\u7C89", primary: { r: 255, g: 45, b: 85 }, secondary: { r: 255, g: 153, b: 204 } },
    { name: "\u9ED1", primary: { r: 44, g: 44, b: 46 }, secondary: { r: 99, g: 99, b: 102 } },
    { name: "\u767D", primary: { r: 242, g: 242, b: 247 }, secondary: { r: 199, g: 199, b: 204 } }
  ];
  var SKIN_PATTERNS = [
    "solid",
    "gradient",
    "striped",
    "dotted",
    "neon",
    "rainbow",
    "camo",
    "galaxy"
  ];
  var GAME_CONFIG = {
    // World
    WORLD_WIDTH: 3e3,
    WORLD_HEIGHT: 3e3,
    // Tick rate
    SERVER_TICK_RATE: 30,
    // 30 Hz server updates（逻辑 tick，不随渲染帧率改）
    CLIENT_RENDER_FPS: 30,
    // 全站统一 30fps；此常量未被引用，仅作口径标注
    // Snake
    INITIAL_SNAKE_LENGTH: 10,
    INITIAL_SNAKE_SPEED: 6,
    // Increased from 3 to 6
    BOOST_SPEED_MULTIPLIER: 2,
    // Increased from 1.8 to 2.0
    BOOST_SEGMENT_COST: 0.1,
    // Lose segments while boosting
    SNAKE_SEGMENT_RADIUS: 12,
    SNAKE_SEGMENT_SPACING: 8,
    // Food
    FOOD_COUNT: 300,
    FOOD_RADIUS_MIN: 5,
    FOOD_RADIUS_MAX: 12,
    FOOD_VALUE_MIN: 1,
    FOOD_VALUE_MAX: 5,
    SNAKE_REMAINS_VALUE_MULTIPLIER: 2,
    // Power-ups
    POWERUP_SPAWN_INTERVAL: 1e4,
    // 10 seconds
    POWERUP_MAX_COUNT: 10,
    POWERUP_RADIUS: 20,
    POWERUP_DURATIONS: {
      shield: 5e3,
      speed: 8e3,
      magnet: 1e4,
      slow_others: 6e3
    },
    // Collision
    HEAD_COLLISION_RADIUS: 15,
    BODY_COLLISION_CHECK_COUNT: 10,
    // Reduced from 20 for performance
    // Leaderboard
    LEADERBOARD_SIZE: 10,
    // Bots（温和削弱：少两只、决策更慢、复活更迟）
    BOT_COUNT: 3,
    BOT_RESPAWN_DELAY: 5e3,
    BOT_DECISION_INTERVAL: 260
    // ms between AI decisions
  };
  function colorToRgb(color) {
    return `rgb(${color.r}, ${color.g}, ${color.b})`;
  }
  function colorToRgba(color, alpha) {
    return `rgba(${color.r}, ${color.g}, ${color.b}, ${alpha})`;
  }

  // client/src/game/Renderer.ts
  /** 沿「头走过的轨迹」往回量 dist，返回身体该在的位置。
   *  trail 是权威坐标，oldest -> newest；head 是已加上预测偏移的头。
   *  相邻点距离过大说明世界环绕（wrap），直接断开，避免身体瞬移穿屏。 */
  function pointOnTrail(trail, head, dist) {
    if (!trail || trail.length === 0 || dist <= 0) return { x: head.x, y: head.y };
    var left = dist;
    var prevX = head.x, prevY = head.y;
    for (var k = trail.length - 1; k >= 0 && left > 0; k--) {
      var p = trail[k];
      var dx = prevX - p.x, dy = prevY - p.y;
      var seg = Math.sqrt(dx * dx + dy * dy);
      if (seg > 240) break;
      if (seg >= left) {
        var t = left / seg;
        return { x: prevX - dx * t, y: prevY - dy * t };
      }
      left -= seg;
      prevX = p.x; prevY = p.y;
    }
    return { x: prevX, y: prevY };
  }
  var Renderer = class {
    constructor(ctx, camera) {
      __publicField(this, "ctx");
      __publicField(this, "camera");
      __publicField(this, "sprites", null);
      __publicField(this, "gridSize", 50);
      __publicField(this, "gridColor", "rgba(255, 255, 255, 0.03)");
      __publicField(this, "gridPattern", null);
      __publicField(this, "powerUpIcons", {
        shield: "\u{1F6E1}\uFE0F",
        speed: "\u26A1",
        magnet: "\u{1F9F2}",
        slow_others: "\u{1F40C}"
      });
      this.ctx = ctx;
      this.camera = camera;
    }
    setSprites(bank) {
      this.sprites = bank;
    }
    /** 50×50 的网格瓦片只生成一次，之后每帧只是一个 fillRect */
    ensureGridPattern() {
      if (this.gridPattern) return this.gridPattern;
      const tile = document.createElement("canvas");
      tile.width = tile.height = this.gridSize;
      const t = tile.getContext("2d");
      if (!t) return null;
      t.strokeStyle = this.gridColor;
      t.lineWidth = 1;
      t.beginPath();
      t.moveTo(0.5, 0);
      t.lineTo(0.5, this.gridSize);
      t.moveTo(0, 0.5);
      t.lineTo(this.gridSize, 0.5);
      t.stroke();
      this.gridPattern = this.ctx.createPattern(tile, "repeat");
      return this.gridPattern;
    }
    drawGrid(_worldSize) {
      const ctx = this.ctx;
      const v = this.camera.getViewport();
      const pat = this.ensureGridPattern();
      if (pat) {
        ctx.fillStyle = pat;
        ctx.fillRect(v.x, v.y, v.width, v.height);
      } else {
        ctx.strokeStyle = this.gridColor;
        ctx.lineWidth = 1;
        ctx.beginPath();
        const sx = Math.floor(v.x / this.gridSize) * this.gridSize;
        const sy = Math.floor(v.y / this.gridSize) * this.gridSize;
        for (let x = sx; x <= v.x + v.width + this.gridSize; x += this.gridSize) {
          ctx.moveTo(x, sy);
          ctx.lineTo(x, v.y + v.height + this.gridSize);
        }
        for (let y = sy; y <= v.y + v.height + this.gridSize; y += this.gridSize) {
          ctx.moveTo(sx, y);
          ctx.lineTo(v.x + v.width + this.gridSize, y);
        }
        ctx.stroke();
      }
    }
    drawWorldBorder(worldSize) {
      const ctx = this.ctx;
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "#ff6b6b";
      ctx.lineWidth = 4;
      ctx.strokeRect(0, 0, worldSize.width, worldSize.height);
    }
    drawSnake(snake, isCurrentPlayer, dx, dy, headTrail) {
      if (!snake || !snake.segments || snake.segments.length === 0) return;
      if (!snake.color) snake.color = { r: 255, g: 255, b: 255 };
      if (!snake.gradientColor) snake.gradientColor = { r: 200, g: 200, b: 200 };
      const ctx = this.ctx;
      const segments = snake.segments;
      const prevAlpha = ctx.globalAlpha;
      // ★ 头动、身体跟着头走过的轨迹走：
      //   以前给整条蛇的每个节都加同一个预测偏移，看起来就是「整条蛇一起平移」，
      //   和把画布往上移没区别。现在只有第 0 节（头）吃预测偏移，
      //   身体第 i 节沿 headTrail 往回量 i * SEGMENT_SPACING 取点，
      //   于是头先走、身体一节一节沿着头的路径跟上来。
      const ox = dx || 0, oy = dy || 0;
      const off = Math.sqrt(ox * ox + oy * oy);
      const headPos = segments[0] && segments[0].position;
      const predictedHead = headPos ? { x: headPos.x + ox, y: headPos.y + oy } : null;
      for (let i = segments.length - 1; i >= 0; i--) {
        const segment = segments[i];
        if (!segment || !segment.position) continue;
        let px = segment.position.x, py = segment.position.y;
        if (i === 0) {
          px += ox; py += oy;
        } else if (isCurrentPlayer && headTrail && headTrail.length && predictedHead) {
          const p = pointOnTrail(headTrail, predictedHead, i * GAME_CONFIG.SNAKE_SEGMENT_SPACING);
          px = p.x; py = p.y;
        }
        if (!this.camera.isVisible({ x: px, y: py }, segment.radius * 1.6 + 22 + off)) continue;
        const t = i / segments.length;
        const R = segment.radius * 1.55 + 1;
        const kind = i === 0 ? "head" : "body";
        const spr = this.sprites && this.sprites.getFor(kind, snake.id, snake.color, R * 2);
        if (spr) {
          const half = spr.width / 2;
          ctx.globalAlpha = 1 - t * 0.38;
          ctx.drawImage(spr, Math.round(px - half), Math.round(py - half));
        } else {
          ctx.globalAlpha = 1;
          ctx.beginPath();
          ctx.arc(px, py, R, 0, Math.PI * 2);
          ctx.fillStyle = colorToRgba(snake.color, 1 - t * 0.5);
          ctx.fill();
        }
        if (isCurrentPlayer && i === 0) {
          ctx.globalAlpha = 1;
          ctx.beginPath();
          ctx.arc(px, py, R + 1, 0, Math.PI * 2);
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }
      ctx.globalAlpha = prevAlpha;
      if (this.camera.isVisible(snake.segments[0].position, 50 + off)) {
        if (!this.sprites || !this.sprites.has("head") || this.sprites.eyes) {
          this.drawSnakeEyes(snake, ox, oy);
        }
        this.drawSnakeName(snake, isCurrentPlayer, ox, oy);
      }
    }
    drawTouchIndicator(position) {
      const ctx = this.ctx;
      ctx.beginPath();
      ctx.arc(position.x, position.y, 20, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.5)";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(position.x, position.y, 10, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255, 255, 255, 0.3)";
      ctx.fill();
    }
    drawSnakeEyes(snake, dx, dy) {
      const ctx = this.ctx;
      const head = snake.segments[0];
      const direction = snake.direction;
      const ox = dx || 0, oy = dy || 0;
      const eyeOffset = head.radius * 0.4;
      const eyeRadius = head.radius * 0.25;
      const pupilRadius = eyeRadius * 0.5;
      const perpX = Math.cos(direction + Math.PI / 2);
      const perpY = Math.sin(direction + Math.PI / 2);
      const forwardX = Math.cos(direction);
      const forwardY = Math.sin(direction);
      const hx = head.position.x + ox, hy = head.position.y + oy;
      const lx = hx + perpX * eyeOffset + forwardX * eyeOffset;
      const ly = hy + perpY * eyeOffset + forwardY * eyeOffset;
      const rx = hx - perpX * eyeOffset + forwardX * eyeOffset;
      const ry = hy - perpY * eyeOffset + forwardY * eyeOffset;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(lx, ly, eyeRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(rx, ry, eyeRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#000000";
      const px = forwardX * eyeRadius * 0.3, py = forwardY * eyeRadius * 0.3;
      ctx.beginPath();
      ctx.arc(lx + px, ly + py, pupilRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(rx + px, ry + py, pupilRadius, 0, Math.PI * 2);
      ctx.fill();
    }
    drawSnakeName(snake, isCurrentPlayer, dx, dy) {
      const ctx = this.ctx;
      const head = snake.segments[0];
      const ox = dx || 0, oy = dy || 0;
      ctx.font = 'bold 14px "Segoe UI", sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      const name = snake.name;
      // measureText 每帧每条蛇都跑一次，按名字缓存即可（字体固定）
      if (!this._nameW || this._nameW.name !== name) {
        this._nameW = { name, w: ctx.measureText(name).width };
      }
      const textWidth = this._nameW.w;
      const hx = head.position.x + ox, hy = head.position.y + oy;
      ctx.fillStyle = "rgba(0, 0, 0, 0.5)";
      ctx.fillRect(hx - textWidth / 2 - 4, hy - head.radius - 24, textWidth + 8, 18);
      ctx.fillStyle = isCurrentPlayer ? "#00d9ff" : "#ffffff";
      ctx.fillText(name, hx, hy - head.radius - 8);
    }
    drawFood(food) {
      const R = food.radius * 1.9 + 2;
      if (!this.camera.isVisible(food.position, R + 8)) return;
      const ctx = this.ctx;
      const spr = this.sprites && this.sprites.getFor("food", food.id, food.color, R * 2);
      if (spr) {
        const half = spr.width / 2;
        ctx.drawImage(spr, Math.round(food.position.x - half), Math.round(food.position.y - half));
        return;
      }
      ctx.fillStyle = colorToRgb(food.color);
      ctx.beginPath();
      ctx.arc(food.position.x, food.position.y, R, 0, Math.PI * 2);
      ctx.fill();
    }
    drawPowerUp(powerUp) {
      if (!this.camera.isVisible(powerUp.position, powerUp.radius + 20)) return;
      const ctx = this.ctx;
      const pulse = Math.sin(Date.now() / 200) * 0.2 + 1;
      const radius = powerUp.radius * pulse;
      const color = this.getPowerUpColor(powerUp.type);
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.arc(powerUp.position.x, powerUp.position.y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.font = `${radius}px sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(this.powerUpIcons[powerUp.type], powerUp.position.x, powerUp.position.y);
    }
    getPowerUpColor(type) {
      switch (type) {
        case "shield":
          return "#00ffff";
        case "speed":
          return "#ffff00";
        case "magnet":
          return "#ff00ff";
        case "slow_others":
          return "#00ff00";
        default:
          return "#ffffff";
      }
    }
  };

  // client/src/game/Camera.ts
  var Camera = class {
    constructor(_worldSize) {
      __publicField(this, "x", 0);
      __publicField(this, "y", 0);
      __publicField(this, "viewWidth", 0);
      __publicField(this, "viewHeight", 0);
      __publicField(this, "targetX", 0);
      __publicField(this, "targetY", 0);
      __publicField(this, "smoothing", 0.1);
    }
    updateViewport(width, height) {
      this.viewWidth = width;
      this.viewHeight = height;
    }
    updateWorldSize(_size) {
    }
    follow(position) {
      this.targetX = position.x - this.viewWidth / 2;
      this.targetY = position.y - this.viewHeight / 2;
      this.x += (this.targetX - this.x) * this.smoothing;
      this.y += (this.targetY - this.y) * this.smoothing;
    }
    apply(ctx) {
      ctx.save();
      ctx.translate(-this.x, -this.y);
    }
    reset(ctx) {
      ctx.restore();
    }
    getViewport() {
      return {
        x: this.x,
        y: this.y,
        width: this.viewWidth,
        height: this.viewHeight
      };
    }
    screenToWorld(screenX, screenY) {
      return {
        x: screenX + this.x,
        y: screenY + this.y
      };
    }
    worldToScreen(worldX, worldY) {
      return {
        x: worldX - this.x,
        y: worldY - this.y
      };
    }
    isVisible(position, radius) {
      return position.x + radius > this.x && position.x - radius < this.x + this.viewWidth && position.y + radius > this.y && position.y - radius < this.y + this.viewHeight;
    }
  };

  // client/src/game/Input.ts
  var Input = class {
    constructor(canvas) {
      __publicField(this, "canvas");
      __publicField(this, "mouseX", 0);
      __publicField(this, "mouseY", 0);
      __publicField(this, "touchX", 0);
      __publicField(this, "touchY", 0);
      __publicField(this, "isTouching", false);
      __publicField(this, "boostActive", false);
      __publicField(this, "isMobile");
      // 奶蛙宇宙：固定大摇杆（外圈一个圆，中间圆点在圆里划）
      // padDir 是「连续向量」而不是八向离散值：拖多远都算，方向角由 atan2 直接得出
      __publicField(this, "padDir", { x: 0, y: 0 });
      __publicField(this, "padActive", false);
      __publicField(this, "padBoostHeld", false);
      // 全屏触摸拖动时记下手指起点，给「跟着手指浮出来的摇杆」用
      __publicField(this, "touchOrigin", null);
      this.canvas = canvas;
      this.isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
      this.setupMouseListeners();
      this.setupTouchListeners();
      this.setupKeyboardListeners();
      this.setupMobileControls();
      this.setupPadControls();
    }
    /* 固定大摇杆：pointer 事件同时兼容触摸与鼠标。
       按住圆点往任意方向推 → 输出连续方向角；松开自动回中并恢复鼠标/全屏拖动操作。
       行程 = 外圈半径 - 圆点半径 - 留边，比旧的四向按钮大得多。 */
    setupPadControls() {
      const stick = document.getElementById("padStick");
      const knob = document.getElementById("padStickKnob");
      let pid = null;
      const apply = (e) => {
        if (!stick || !knob) return;
        const r2 = stick.getBoundingClientRect();
        const cx = r2.left + r2.width / 2;
        const cy = r2.top + r2.height / 2;
        let dx = e.clientX - cx, dy = e.clientY - cy;
        const d = Math.hypot(dx, dy);
        const max = Math.max(12, r2.width / 2 - knob.offsetWidth / 2 - 6);
        if (d > max) {
          dx = dx / d * max;
          dy = dy / d * max;
        }
        knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
        this.padDir = { x: dx, y: dy };
        this.padActive = d > 5;
      };
      const reset = () => {
        pid = null;
        if (knob) knob.style.transform = "translate(-50%, -50%)";
        if (stick) stick.classList.remove("dragging");
        this.padDir = { x: 0, y: 0 };
        this.padActive = false;
      };
      if (stick) {
        stick.addEventListener("pointerdown", (e) => {
          if (e.pointerType === "mouse" && e.button !== 0) return;
          e.preventDefault();
          pid = e.pointerId;
          stick.classList.add("dragging");
          try {
            stick.setPointerCapture(e.pointerId);
          } catch (err) {
          }
          apply(e);
        });
        stick.addEventListener("pointermove", (e) => {
          if (pid !== e.pointerId) return;
          e.preventDefault();
          apply(e);
        });
        ["pointerup", "pointercancel", "lostpointercapture"].forEach(
          (t) => stick.addEventListener(t, reset)
        );
      }
      const boost = document.getElementById("padBoost");
      if (boost) {
        const on2 = (e) => {
          e.preventDefault();
          this.padBoostHeld = true;
          boost.classList.add("pressed");
          try {
            boost.setPointerCapture(e.pointerId);
          } catch (err) {
          }
        };
        const off = () => {
          this.padBoostHeld = false;
          boost.classList.remove("pressed");
        };
        boost.addEventListener("pointerdown", on2);
        boost.addEventListener("pointerup", off);
        boost.addEventListener("pointercancel", off);
        boost.addEventListener("lostpointercapture", off);
      }
      window.addEventListener("blur", () => {
        reset();
        this.padBoostHeld = false;
        document.querySelectorAll(".pad-boost.pressed").forEach((el) => el.classList.remove("pressed"));
      });
      window.__snakePadState = () => ({ ...this.padDir, active: this.padActive });
    }
    setupMouseListeners() {
      this.canvas.addEventListener("mousemove", (e) => {
        this.mouseX = e.clientX;
        this.mouseY = e.clientY;
      });
      this.canvas.addEventListener("mousedown", (e) => {
        if (e.button === 0) {
          this.boostActive = true;
        }
      });
      this.canvas.addEventListener("mouseup", (e) => {
        if (e.button === 0) {
          this.boostActive = false;
        }
      });
      this.canvas.addEventListener("contextmenu", (e) => {
        e.preventDefault();
      });
    }
    setupTouchListeners() {
      const touchZone = this.canvas;
      document.body.addEventListener("touchstart", (e) => {
        if (e.target === this.canvas || e.target === document.getElementById("mobileControls")) {
          e.preventDefault();
        }
      }, { passive: false });
      touchZone.addEventListener("touchstart", (e) => {
        this.isTouching = true;
        const touch = e.touches[0];
        this.touchX = touch.clientX;
        this.touchY = touch.clientY;
        this.touchOrigin = { x: touch.clientX, y: touch.clientY };
      }, { passive: false });
      touchZone.addEventListener("touchmove", (e) => {
        if (!this.isTouching) return;
        const touch = e.touches[0];
        this.touchX = touch.clientX;
        this.touchY = touch.clientY;
      }, { passive: false });
      touchZone.addEventListener("touchend", () => {
        this.isTouching = false;
        this.touchOrigin = null;
      });
      touchZone.addEventListener("touchcancel", () => {
        this.isTouching = false;
        this.touchOrigin = null;
      });
      const mobileControls = document.getElementById("mobileControls");
      if (mobileControls) {
        mobileControls.addEventListener("touchstart", (e) => {
          this.isTouching = true;
          const touch = e.touches[0];
          this.touchX = touch.clientX;
          this.touchY = touch.clientY;
        });
        mobileControls.addEventListener("touchmove", (e) => {
          if (!this.isTouching) return;
          const touch = e.touches[0];
          this.touchX = touch.clientX;
          this.touchY = touch.clientY;
        });
        mobileControls.addEventListener("touchend", () => {
          this.isTouching = false;
        });
      }
    }
    setupKeyboardListeners() {
      window.addEventListener("keydown", (e) => {
        if (e.code === "Space") {
          e.preventDefault();
          this.boostActive = true;
        }
      });
      window.addEventListener("keyup", (e) => {
        if (e.code === "Space") {
          this.boostActive = false;
        }
      });
    }
    setupMobileControls() {
      const boostButton = document.getElementById("boostButton");
      if (!boostButton) return;
      boostButton.addEventListener("touchstart", (e) => {
        e.preventDefault();
        this.boostActive = true;
      });
      boostButton.addEventListener("touchend", () => {
        this.boostActive = false;
      });
      boostButton.addEventListener("touchcancel", () => {
        this.boostActive = false;
      });
    }
    getDirection(camera) {
      if (this.padActive && (this.padDir.x !== 0 || this.padDir.y !== 0)) {
        return Math.atan2(this.padDir.y, this.padDir.x);
      }
      let targetX;
      let targetY;
      const viewport = camera.getViewport();
      const centerX = viewport.x + viewport.width / 2;
      const centerY = viewport.y + viewport.height / 2;
      if (this.isMobile && this.isTouching) {
        const screenCenterX = window.innerWidth / 2;
        const screenCenterY = window.innerHeight / 2;
        const dx2 = this.touchX - screenCenterX;
        const dy2 = this.touchY - screenCenterY;
        return Math.atan2(dy2, dx2);
      }
      targetX = this.mouseX + viewport.x;
      targetY = this.mouseY + viewport.y;
      const dx = targetX - centerX;
      const dy = targetY - centerY;
      return Math.atan2(dy, dx);
    }
    isBoosting() {
      return this.boostActive || this.padBoostHeld;
    }
    getMousePosition() {
      return { x: this.mouseX, y: this.mouseY };
    }
    getTouchPosition() {
      if (!this.isTouching) return null;
      return { x: this.touchX, y: this.touchY };
    }
    getTouchOrigin() {
      return this.isTouching ? this.touchOrigin : null;
    }
  };

  // client/src/game/Sprites.ts
  var KIND_KEYS = ["food", "body", "head"];
  var MAX_SCAN = 16;
  var BASE_PX = 96;
  var COLOR_INDEX = [
    [255, 59, 48],
    [255, 149, 0],
    [255, 204, 0]
  ];
  function probeNames(kind) {
    const a = [`${kind}.png`];
    for (let i = 1; i <= MAX_SCAN; i++) a.push(`${kind}-${i}.png`);
    return a;
  }
  function loadOne(url2) {
    return new Promise((resolve) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => resolve(img.naturalWidth > 0 ? { img, src: url2 } : null);
      img.onerror = () => resolve(null);
      img.src = url2;
    });
  }
  var SpriteBank = class {
    constructor(baseUrl = "./img/") {
      __publicField(this, "pools", { food: [], body: [], head: [] });
      __publicField(this, "cache", /* @__PURE__ */ new Map());
      // ★ 卡顿修复：按「实际显示直径」预缩放好的离屏图。
      // 原来每帧都把 96px 的图 drawImage 缩放到 23~40px，几百次双线性采样非常贵；
      // 现在每种尺寸只缩放一次，帧循环里 drawImage 不带宽高，直接贴图。
      __publicField(this, "sizedCache", /* @__PURE__ */ new Map());
      __publicField(this, "baseUrl");
      __publicField(this, "ready", false);
      __publicField(this, "tint", 0.15);
      // 叠多少原颜色（0 = 纯照片，1 = 完全盖住照片）
      __publicField(this, "eyes", false);
      // 用图片时还画不画那对白眼睛（默认不画，头像更干净）
      __publicField(this, "usedManifest", false);
      __publicField(this, "byColor", false);
      // 按对象自身颜色选对应色的圆点（皮肤选择器照常生效）
      __publicField(this, "manifest", null);
      this.baseUrl = baseUrl;
    }
    /** 页面一打开就后台加载；不阻塞进游戏，加载完下一帧自动切到图片 */
    async load() {
      let names = null;
      try {
        const r2 = await fetch(this.baseUrl + "\u6E05\u5355.json", { cache: "no-cache" });
        if (r2.ok) {
          const j = await r2.json();
          this.manifest = j;
          if (typeof j.tint === "number") this.tint = Math.max(0, Math.min(1, j.tint));
          if (typeof j.eyes === "boolean") this.eyes = j.eyes;
          if (j.byColor === true) this.byColor = true;
          if (Array.isArray(j.food) || Array.isArray(j.body) || Array.isArray(j.head)) {
            names = {
              food: (Array.isArray(j.food) ? j.food : []).map(String),
              body: (Array.isArray(j.body) ? j.body : []).map(String),
              head: (Array.isArray(j.head) ? j.head : []).map(String)
            };
            this.usedManifest = true;
          }
        }
      } catch (e) {
      }
      if (!names) {
        names = {
          food: probeNames("food"),
          body: probeNames("body"),
          head: probeNames("head")
        };
      }
      await Promise.all(KIND_KEYS.map(async (kind) => {
        const list = await Promise.all(
          names[kind].map((n) => loadOne(this.baseUrl + n))
        );
        this.pools[kind] = list.filter(Boolean);
      }));
      if (!this.pools.head.length) this.pools.head = this.pools.body;
      this.ready = true;
    }
    has(kind) {
      return this.pools[kind].length > 0;
    }
    count(kind) {
      return this.pools[kind].length;
    }
    sources() {
      return KIND_KEYS.flatMap((k) => this.pools[k].map((x) => x.src));
    }
    stats() {
      return {
        ready: this.ready,
        usedManifest: this.usedManifest,
        byColor: this.byColor,
        tint: this.tint,
        eyes: this.eyes,
        food: this.count("food"),
        body: this.count("body"),
        head: this.count("head"),
        sources: this.sources(),
        cached: this.cache.size
      };
    }
    /** 选图：byColor 时按颜色取对应编号；否则按 id 稳定哈希（同一对象永远同一张） */
    pick(kind, key, color) {
      const p = this.pools[kind];
      if (!p.length) return null;
      if (this.byColor) {
        let best = 0, bd = Infinity;
        for (let i = 0; i < COLOR_INDEX.length; i++) {
          const c = COLOR_INDEX[i];
          const d = (c[0] - color.r) ** 2 + (c[1] - color.g) ** 2 + (c[2] - color.b) ** 2;
          if (d < bd) {
            bd = d;
            best = i;
          }
        }
        return p[best % p.length];
      }
      let h = 0;
      for (let i = 0; i < key.length; i++) h = h * 31 + key.charCodeAt(i) | 0;
      return p[Math.abs(h) % p.length];
    }
    /** 返回已裁圆 + 叠色 + 描边的离屏 canvas；没有图就返回 null 走降级 */
    get(kind, key, color) {
      const item = this.pick(kind, key, color);
      if (!item) return null;
      const c = `${r(color)}|${kind}|${item.src}`;
      const hit = this.cache.get(c);
      if (hit) return hit;
      const cv = document.createElement("canvas");
      cv.width = cv.height = BASE_PX;
      cv.__spriteKey = c;
      const x = cv.getContext("2d");
      if (!x) return null;
      const mid = BASE_PX / 2;
      x.save();
      x.beginPath();
      x.arc(mid, mid, mid - 1.5, 0, Math.PI * 2);
      x.clip();
      const iw = item.img.naturalWidth, ih = item.img.naturalHeight;
      const s = Math.max(BASE_PX / iw, BASE_PX / ih);
      const w = iw * s, h = ih * s;
      x.drawImage(item.img, (BASE_PX - w) / 2, (BASE_PX - h) / 2, w, h);
      if (this.tint > 0) {
        x.globalCompositeOperation = "source-atop";
        x.fillStyle = `rgba(${r(color)},${this.tint})`;
        x.fillRect(0, 0, BASE_PX, BASE_PX);
        x.globalCompositeOperation = "source-over";
      }
      x.restore();
      x.beginPath();
      x.arc(mid, mid, mid - 1.5, 0, Math.PI * 2);
      x.strokeStyle = "rgba(255,255,255,.38)";
      x.lineWidth = 2.5;
      x.stroke();
      if (this.cache.size > 180) this.cache.clear();
      this.cache.set(c, cv);
      return cv;
    }
    /** ★ 卡顿修复：返回「已经缩到目标直径」的贴图，drawImage 时不用再传宽高。
     *  直径按 4px 分档（最多十几个档位），避免为每 1px 都缓存一张图。 */
    getFor(kind, key, color, diameter) {
      const base = this.get(kind, key, color);
      if (!base) return null;
      const d = Math.max(12, Math.min(128, Math.round(diameter / 4) * 4));
      if (d === BASE_PX) return base;
      const sk = `${base.__spriteKey}|${d}`;
      const hit = this.sizedCache.get(sk);
      if (hit) return hit;
      const cv = document.createElement("canvas");
      cv.width = cv.height = d;
      const x = cv.getContext("2d");
      if (!x) return base;
      x.imageSmoothingEnabled = true;
      x.imageSmoothingQuality = "low";
      x.drawImage(base, 0, 0, d, d);
      if (this.sizedCache.size > 120) this.sizedCache.clear();
      this.sizedCache.set(sk, cv);
      return cv;
    }
  };
  function r(c) {
    const q = (n) => Math.max(0, Math.min(255, Math.round(Number(n) || 0)));
    return `${q(c.r)},${q(c.g)},${q(c.b)}`;
  }

  // client/src/game/Game.ts
  var Game = class {
    constructor() {
      __publicField(this, "canvas");
      __publicField(this, "ctx");
      __publicField(this, "socket");
      __publicField(this, "renderer");
      __publicField(this, "camera");
      __publicField(this, "input");
      __publicField(this, "sprites");
      __publicField(this, "playerId", null);
      __publicField(this, "worldSize", {
        width: GAME_CONFIG.WORLD_WIDTH,
        height: GAME_CONFIG.WORLD_HEIGHT
      });
      __publicField(this, "players", /* @__PURE__ */ new Map());
      __publicField(this, "foods", /* @__PURE__ */ new Map());
      __publicField(this, "powerUps", /* @__PURE__ */ new Map());
      // ★ 游戏内「实时榜」已停用：HUD 改成显示后台同款全服历史最高分榜
      //   （见 main.ts 的 renderSnakeRank，数据源 offline://snake/rank → 本机成绩表）
      __publicField(this, "isRunning", false);
      __publicField(this, "isPaused", false);
      __publicField(this, "animationFrameId", null);
      // ---- 帧率 / 画质自适应 ----
      // 全站统一 30fps：rAF 在 60Hz 屏上约 16.7ms 一跳，阈值取 30ms
      // （1000/30 × 0.9）让「每两帧画一次」稳定落在 30fps；
      // 直接写 33.33ms 会因浮点边界跳过两帧、反而退化成 20fps。
      __publicField(this, "RENDER_FPS", 30);
      __publicField(this, "MIN_FRAME_MS", 1e3 / 30 * 0.9);
      __publicField(this, "lastRenderAt", 0);
      __publicField(this, "lastMinimapAt", 0);
      __publicField(this, "lastStatsAt", 0);
      __publicField(this, "dprCap", 1.5);
      __publicField(this, "renderCostSum", 0);
      __publicField(this, "renderSamples", 0);
      /* ---- ★ 客户端本地预测（解决「一两秒才反应」的核心）----
       * 原来每一帧都只能画「服务端上一次发来的位置」，网络 RTT 多少就延迟多少。
       * 现在维护一个按时间衰减的预测偏移向量：摇杆一动立刻在屏幕上走，
       * 权威快照只更新基准点、不做任何拉回，所以收包瞬间不会倒退，
       * 衰减按时间算、与回包频率无关，网络多慢都稳定，也不依赖 WebSocket。 */
      __publicField(this, "localDir", 0);
      __publicField(this, "lastStepAt", 0);
      /** ★ 预测渲染偏移：每帧按时间指数衰减 + 按输入累加。
       *  衰减是「按时间」而不是「按收到几个包」，所以网络多慢都稳定在约 40px，
       *  不会漂移、不会因滞后快照倒退，也不依赖 WebSocket 是否连上。 */
      __publicField(this, "predictVec", { x: 0, y: 0 });
      /** 当前玩家头部的权威坐标轨迹（oldest -> newest），只用于渲染层跟随，不改权威数据 */
      __publicField(this, "headTrail", []);
      __publicField(this, "PREDICT_TAU", 0.35);
      // 秒，稳态偏移 ≈ 速度 × TAU ≈ 42px
      __publicField(this, "PREDICT_MAX", 90);
      // 硬上限，防止极端情况离谱
      __publicField(this, "netInfo", { transport: "?", rtt: 0 });
      __publicField(this, "onDeath", null);
      __publicField(this, "onRespawn", null);
      __publicField(this, "onPowerUps", null);
      this.canvas = document.getElementById("gameCanvas");
      this.ctx = this.canvas.getContext("2d", { alpha: false });
      this.socket = new SocketClient();
      this.camera = new Camera(this.worldSize);
      this.renderer = new Renderer(this.ctx, this.camera);
      this.input = new Input(this.canvas);
      this.sprites = new SpriteBank("./snake/img/");
      window.__snakeSprites = this.sprites;
      window.__snakePerf = { frames: 0, dpr: this.dprCap, avgRenderMs: 0 };
      this.setupCanvas();
      this.setupSocketHandlers();
      let rz = null;
      const onResize = () => {
        if (rz) clearTimeout(rz);
        rz = setTimeout(() => this.setupCanvas(), 120);
      };
      window.addEventListener("resize", onResize);
      window.addEventListener("orientationchange", () => setTimeout(() => this.setupCanvas(), 250));
      if (window.visualViewport) window.visualViewport.addEventListener("resize", onResize);
      this.sprites.load().then(() => {
        this.renderer.setSprites(this.sprites);
        window.__snakeSpritesReady = true;
      }).catch(() => {
      });
    }
    setupCanvas() {
      const w = Math.max(320, window.innerWidth);
      const h = Math.max(240, window.innerHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, this.dprCap);
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      this.canvas.style.width = w + "px";
      this.canvas.style.height = h + "px";
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.camera.updateViewport(w, h);
      const perf = window.__snakePerf;
      if (perf) perf.dpr = dpr;
    }
    /** 连续 90 帧的 render 平均耗时太慢就降画质，恢复后再升回 */
    adaptQuality(costMs) {
      this.renderCostSum += costMs;
      this.renderSamples++;
      const perf = window.__snakePerf;
      if (perf) {
        perf.frames++;
        perf.avgRenderMs = this.renderCostSum / this.renderSamples;
      }
      if (this.renderSamples < 90) return;
      const avg = this.renderCostSum / this.renderSamples;
      this.renderCostSum = 0;
      this.renderSamples = 0;
      if (perf) perf.avgRenderMs = avg;
      if (avg > 14 && this.dprCap > 1) {
        this.dprCap = 1;
        this.setupCanvas();
      } else if (avg < 6 && this.dprCap < 1.5) {
        this.dprCap = 1.5;
        this.setupCanvas();
      }
    }
    setupSocketHandlers() {
      this.socket.onGameState = (state) => {
        this.players.clear();
        for (const [id, snake] of state.players) this.players.set(id, snake);
        this.foods.clear();
        for (const [id, food] of state.foods) this.foods.set(id, food);
        this.powerUps.clear();
        for (const [id, powerUp] of state.powerUps) this.powerUps.set(id, powerUp);
        this.worldSize = state.worldSize;
        const me = this.playerId ? this.players.get(this.playerId) : null;
        this.onPowerUps?.(me && me.activePowerUps || []);
        if (me && me.isAlive && me.segments[0]) {
          if (!Number.isFinite(this.localDir)) this.localDir = me.direction;
          // 记录头走过的真实位置，给身体节沿轨迹跟随用
          const hp = me.segments[0].position;
          const last = this.headTrail[this.headTrail.length - 1];
          if (last && Math.hypot(hp.x - last.x, hp.y - last.y) > 240) {
            this.headTrail.length = 0;           // 绕世界边界，断开重来
          }
          this.headTrail.push({ x: hp.x, y: hp.y });
          if (this.headTrail.length > 800) this.headTrail.shift();
        } else {
          this.predictVec.x = 0;
          this.predictVec.y = 0;
          this.headTrail.length = 0;
        }
      };
      this.socket.onNet = (info) => {
        this.netInfo = info;
        this.updateNetBadge();
      };
      this.socket.onLeaderboard = () => {
      };
      this.socket.onJoined = (data) => {
        this.playerId = data.playerId;
        this.worldSize = data.worldSize;
        this.camera.updateWorldSize(this.worldSize);
        this.predictVec.x = 0;
        this.predictVec.y = 0;
        this.headTrail.length = 0;
      };
      this.socket.onDied = (data) => {
        const player = this.players.get(this.playerId);
        const length = player?.segments.length ?? 0;
        this.predictVec.x = 0;
        this.predictVec.y = 0;
        this.headTrail.length = 0;
        this.onDeath?.(data.score, length);
      };
    }
    /** HUD 右下角一行小字：WS / POLL + 实测延迟，方便一眼定位是不是反代没配好 */
    updateNetBadge() {
      const el = document.getElementById("netBadge");
      if (!el) return;
      const { transport, rtt } = this.netInfo;
      const slow = transport !== "WS" || rtt > 150;
      el.textContent = `${transport} \xB7 ${rtt}ms`;
      el.classList.toggle("slow", slow);
      el.title = slow ? "\u5F53\u524D\u8D70\u957F\u8F6E\u8BE2 / \u5EF6\u8FDF\u504F\u9AD8\uFF1A\u5728\u53CD\u5411\u4EE3\u7406\u914D\u7F6E\u91CC\u52A0\u4E24\u884C Upgrade \u4E0E proxy_buffering off \u5373\u53EF\u6839\u6CBB" : "WebSocket \u76F4\u8FDE\uFF0C\u5EF6\u8FDF\u6B63\u5E38";
    }
    async connect(serverUrl) {
      await this.socket.connect(serverUrl);
    }
    joinGame(playerName, skin) {
      this.socket.joinGame(playerName, skin);
    }
    respawn(playerName, skin) {
      this.socket.respawn(playerName, skin);
      this.onRespawn?.();
    }
    start() {
      if (this.isRunning) return;
      this.isRunning = true;
      this.isPaused = false;
      this.lastRenderAt = 0;
      this.gameLoop();
    }
    pause() {
      this.isPaused = true;
    }
    resume() {
      if (!this.isPaused) return;
      this.isPaused = false;
      this.lastRenderAt = 0;
      this.gameLoop();
    }
    stop() {
      this.isRunning = false;
      if (this.animationFrameId) {
        cancelAnimationFrame(this.animationFrameId);
        this.animationFrameId = null;
      }
      this.socket.disconnect();
    }
    gameLoop() {
      if (!this.isRunning || this.isPaused) return;
      this.animationFrameId = requestAnimationFrame(() => this.gameLoop());
      const now = performance.now();
      if (now - this.lastRenderAt < this.MIN_FRAME_MS) return;
      this.lastRenderAt = now;
      if (document.hidden) return;
      try {
        this.update(now);
        const t0 = performance.now();
        this.render(now);
        this.adaptQuality(performance.now() - t0);
      } catch (e) {
        console.error("Game loop error:", e);
      }
    }
    update(now) {
      const player = this.playerId ? this.players.get(this.playerId) : null;
      const dt = Math.min(0.08, this.lastStepAt ? (now - this.lastStepAt) / 1e3 : 0.033);
      this.lastStepAt = now;
      if (player && player.isAlive && player.segments[0]) {
        const target = this.input.getDirection(this.camera);
        let diff = target - this.localDir;
        while (diff <= -Math.PI) diff += Math.PI * 2;
        while (diff > Math.PI) diff -= Math.PI * 2;
        const maxTurn = Math.PI / 8 * dt * 20;
        this.localDir += Math.max(-maxTurn, Math.min(maxTurn, diff));
        this.localDir = (this.localDir + Math.PI * 2) % (Math.PI * 2);
        const boost = this.input.isBoosting();
        const step = (boost ? 12 : 6) * dt * 20;
        const decay = Math.exp(-dt / this.PREDICT_TAU);
        this.predictVec.x = this.predictVec.x * decay + Math.cos(this.localDir) * step;
        this.predictVec.y = this.predictVec.y * decay + Math.sin(this.localDir) * step;
        const d = Math.hypot(this.predictVec.x, this.predictVec.y);
        if (d > this.PREDICT_MAX) {
          this.predictVec.x = this.predictVec.x / d * this.PREDICT_MAX;
          this.predictVec.y = this.predictVec.y / d * this.PREDICT_MAX;
        }
        const h = player.segments[0].position;
        this.camera.follow({ x: h.x + this.predictVec.x, y: h.y + this.predictVec.y });
        this.socket.sendInput(this.localDir, boost);
      } else {
        if (player && player.segments[0]) this.camera.follow(player.segments[0].position);
      }
      // 调试观测对象复用同一个引用，避免每帧新建 3 个小对象触发 GC
      const pred = window.__snakePredict || (window.__snakePredict = { offset: { x: 0, y: 0 }, dir: 0, head: null, net: null });
      pred.offset.x = this.predictVec.x;
      pred.offset.y = this.predictVec.y;
      pred.dir = this.localDir;
      if (player && player.segments[0]) {
        const hp = player.segments[0].position;
        if (!pred.head) pred.head = { x: 0, y: 0 };
        pred.head.x = hp.x; pred.head.y = hp.y;
      } else pred.head = null;
      pred.net = this.netInfo;
      if (now - this.lastStatsAt > 200) {
        this.lastStatsAt = now;
        this.updateStatsUI(player);
      }
    }
    /** 【已移除】以前这里把整条蛇统一加一个偏移做预测，视觉上等于整条蛇平移。
     *  现在改为：头吃预测偏移，身体沿 headTrail 轨迹跟随（见 Renderer.drawSnake）。 */
    render(now) {
      const vp = this.camera.getViewport();
      this.ctx.fillStyle = "#0f0f23";
      this.ctx.fillRect(0, 0, vp.width, vp.height);
      this.camera.apply(this.ctx);
      this.renderer.drawGrid(this.worldSize);
      this.renderer.drawWorldBorder(this.worldSize);
      for (const food of this.foods.values()) this.renderer.drawFood(food);
      for (const powerUp of this.powerUps.values()) this.renderer.drawPowerUp(powerUp);
      const currentPlayer = this.playerId ? this.players.get(this.playerId) : null;
      for (const snake of this.players.values()) {
        if (snake.id !== this.playerId && snake.isAlive) this.renderer.drawSnake(snake, false);
      }
      // 预测偏移只作用于头；身体沿 headTrail 轨迹跟随，不再整条蛇平移
      if (currentPlayer && currentPlayer.isAlive) {
        this.renderer.drawSnake(currentPlayer, true, this.predictVec.x, this.predictVec.y, this.headTrail);
      }
      this.camera.reset(this.ctx);
      const touchPos = this.input.getTouchPosition();
      if (touchPos) this.renderer.drawTouchIndicator(touchPos);
      if (now - this.lastMinimapAt > 250) {
        this.lastMinimapAt = now;
        this.drawMinimap(currentPlayer);
      }
    }
    drawMinimap(player) {
      const minimapCanvas = document.getElementById("minimap");
      if (!minimapCanvas) return;
      const mctx = minimapCanvas.getContext("2d");
      if (!mctx) return;
      const mw = minimapCanvas.width, mh = minimapCanvas.height;
      mctx.fillStyle = "rgba(26, 26, 46, 0.9)";
      mctx.fillRect(0, 0, mw, mh);
      const sx = mw / this.worldSize.width, sy = mh / this.worldSize.height;
      mctx.fillStyle = "rgba(0, 255, 136, 0.3)";
      mctx.beginPath();
      for (const food of this.foods.values()) {
        mctx.moveTo(food.position.x * sx + 1, food.position.y * sy);
        mctx.arc(food.position.x * sx, food.position.y * sy, 1, 0, Math.PI * 2);
      }
      mctx.fill();
      mctx.fillStyle = "rgba(255, 255, 255, 0.5)";
      mctx.beginPath();
      for (const snake of this.players.values()) {
        if (snake.id !== this.playerId && snake.isAlive && snake.segments[0]) {
          const head = snake.segments[0].position;
          mctx.moveTo(head.x * sx + 2, head.y * sy);
          mctx.arc(head.x * sx, head.y * sy, 2, 0, Math.PI * 2);
        }
      }
      mctx.fill();
      if (player && player.isAlive && player.segments[0]) {
        const head = player.segments[0].position;
        mctx.fillStyle = "#00d9ff";
        mctx.beginPath();
        mctx.arc(head.x * sx, head.y * sy, 3, 0, Math.PI * 2);
        mctx.fill();
        const v = this.camera.getViewport();
        mctx.strokeStyle = "rgba(255, 255, 255, 0.3)";
        mctx.lineWidth = 1;
        mctx.strokeRect(v.x * sx, v.y * sy, v.width * sx, v.height * sy);
      }
    }
    updateStatsUI(player) {
      const s = document.getElementById("currentScore");
      const l = document.getElementById("currentLength");
      if (s && player) s.textContent = player.score.toString();
      if (l && player) l.textContent = player.segments.length.toString();
    }
  };

  // client/src/ui/SkinSelector.ts
  var PATTERN_LABELS = {
    solid: "\u7EAF\u8272",
    gradient: "\u6E10\u53D8",
    striped: "\u6761\u7EB9",
    dotted: "\u6591\u70B9",
    neon: "\u9713\u8679",
    rainbow: "\u5F69\u8679",
    camo: "\u8FF7\u5F69",
    galaxy: "\u94F6\u6CB3"
  };
  var SkinSelector = class {
    constructor() {
      __publicField(this, "selectedColorIndex", 0);
      __publicField(this, "selectedPattern", "gradient");
      __publicField(this, "previewCanvas");
      __publicField(this, "previewCtx");
      this.previewCanvas = document.getElementById("skinPreview");
      this.previewCtx = this.previewCanvas.getContext("2d");
      this.initializeColorPicker();
      this.initializePatternPicker();
      this.updatePreview();
    }
    initializeColorPicker() {
      const container = document.getElementById("colorPicker");
      if (!container) return;
      container.innerHTML = "";
      SKIN_COLORS.slice(0, 3).forEach((color, index) => {
        const btn = document.createElement("button");
        btn.className = `color-option${index === this.selectedColorIndex ? " selected" : ""}`;
        btn.style.background = `rgb(${color.primary.r}, ${color.primary.g}, ${color.primary.b})`;
        btn.title = color.name;
        btn.addEventListener("click", () => {
          this.selectedColorIndex = index;
          this.updateColorSelection();
          this.updatePreview();
        });
        container.appendChild(btn);
      });
    }
    initializePatternPicker() {
      const container = document.getElementById("patternPicker");
      if (!container) return;
      container.innerHTML = "";
      SKIN_PATTERNS.forEach((pattern) => {
        const btn = document.createElement("button");
        btn.className = `pattern-option${pattern === this.selectedPattern ? " selected" : ""}`;
        btn.textContent = PATTERN_LABELS[pattern];
        btn.dataset.pattern = pattern;
        btn.addEventListener("click", () => {
          this.selectedPattern = pattern;
          this.updatePatternSelection();
          this.updatePreview();
        });
        container.appendChild(btn);
      });
    }
    updateColorSelection() {
      const options = document.querySelectorAll(".color-option");
      options.forEach((opt, index) => {
        opt.classList.toggle("selected", index === this.selectedColorIndex);
      });
    }
    updatePatternSelection() {
      const options = document.querySelectorAll(".pattern-option");
      options.forEach((opt) => {
        const optElement = opt;
        opt.classList.toggle("selected", optElement.dataset.pattern === this.selectedPattern);
      });
    }
    updatePreview() {
      const canvas = this.previewCanvas;
      const ctx = this.previewCtx;
      const color = SKIN_COLORS[this.selectedColorIndex];
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const segmentCount = 8;
      const segmentRadius = 12;
      const spacing = (canvas.width - segmentRadius * 2) / (segmentCount - 1);
      const centerY = canvas.height / 2;
      for (let i = segmentCount - 1; i >= 0; i--) {
        const x = segmentRadius + i * spacing;
        const t = i / segmentCount;
        this.drawSegment(ctx, x, centerY, segmentRadius, color, t);
      }
      this.drawEyes(ctx, segmentRadius, centerY, segmentRadius);
    }
    drawSegment(ctx, x, y, radius, color, t) {
      const { primary, secondary } = color;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      switch (this.selectedPattern) {
        case "solid":
          ctx.fillStyle = `rgb(${primary.r}, ${primary.g}, ${primary.b})`;
          break;
        case "gradient": {
          const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
          grad.addColorStop(0, `rgb(${primary.r}, ${primary.g}, ${primary.b})`);
          grad.addColorStop(1, `rgb(${secondary.r}, ${secondary.g}, ${secondary.b})`);
          ctx.fillStyle = grad;
          break;
        }
        case "striped": {
          const stripe = Math.floor(t * 8) % 2 === 0;
          const c = stripe ? primary : secondary;
          ctx.fillStyle = `rgb(${c.r}, ${c.g}, ${c.b})`;
          break;
        }
        case "dotted": {
          ctx.fillStyle = `rgb(${primary.r}, ${primary.g}, ${primary.b})`;
          ctx.fill();
          if (t < 0.9) {
            ctx.beginPath();
            ctx.arc(x, y, radius * 0.4, 0, Math.PI * 2);
            ctx.fillStyle = `rgb(${secondary.r}, ${secondary.g}, ${secondary.b})`;
          }
          break;
        }
        case "neon": {
          ctx.shadowColor = `rgb(${primary.r}, ${primary.g}, ${primary.b})`;
          ctx.shadowBlur = 15;
          ctx.fillStyle = `rgb(${primary.r}, ${primary.g}, ${primary.b})`;
          break;
        }
        case "rainbow": {
          const hue = (t * 360 + Date.now() / 20) % 360;
          ctx.fillStyle = `hsl(${hue}, 80%, 60%)`;
          break;
        }
        case "camo": {
          const camoColors = [primary, secondary, { r: 50, g: 50, b: 50 }];
          const c = camoColors[Math.floor(t * 3) % 3];
          ctx.fillStyle = `rgb(${c.r}, ${c.g}, ${c.b})`;
          break;
        }
        case "galaxy": {
          const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
          grad.addColorStop(0, `rgba(${primary.r}, ${primary.g}, ${primary.b}, 1)`);
          grad.addColorStop(0.5, `rgba(${secondary.r}, ${secondary.g}, ${secondary.b}, 0.8)`);
          grad.addColorStop(1, "rgba(0, 0, 30, 0.9)");
          ctx.fillStyle = grad;
          break;
        }
      }
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    drawEyes(ctx, x, y, radius) {
      const eyeOffset = radius * 0.4;
      const eyeRadius = radius * 0.25;
      const pupilRadius = eyeRadius * 0.5;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(x + eyeOffset, y - eyeOffset, eyeRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x + eyeOffset, y + eyeOffset, eyeRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#000000";
      ctx.beginPath();
      ctx.arc(x + eyeOffset + 2, y - eyeOffset, pupilRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x + eyeOffset + 2, y + eyeOffset, pupilRadius, 0, Math.PI * 2);
      ctx.fill();
    }
    setSkin(skin) {
      if (!skin) return;
      if (typeof skin.colorIndex === "number" && skin.colorIndex >= 0 && skin.colorIndex < 3) {
        this.selectedColorIndex = skin.colorIndex;
      }
      if (skin.pattern && SKIN_PATTERNS.indexOf(skin.pattern) !== -1) {
        this.selectedPattern = skin.pattern;
      }
      this.updateColorSelection();
      this.updatePatternSelection();
      this.updatePreview();
    }
    getSkin() {
      return {
        pattern: this.selectedPattern,
        colorIndex: this.selectedColorIndex
      };
    }
  };

  // client/src/main.ts
  var menuScreen = document.getElementById("menuScreen");
  var deathScreen = document.getElementById("deathScreen");
  var playerNameInput = document.getElementById("playerNameInput");
  var playButton = document.getElementById("playButton");
  var playAgainButton = document.getElementById("playAgainButton");
  var loadingOverlay = document.getElementById("loadingOverlay");
  var hud = document.getElementById("hud");
  var padLayer = document.getElementById("padLayer");
  var fullscreenBtn = document.getElementById("fullscreenBtn");
  var finalScore = document.getElementById("finalScore");
  var finalLength = document.getElementById("finalLength");
  var leaderboardToggle = document.getElementById("leaderboardToggle");
  var leaderboard = document.getElementById("leaderboard");
  if (leaderboardToggle && leaderboard) {
    leaderboardToggle.addEventListener("click", () => {
      leaderboard.classList.toggle("collapsed");
      leaderboardToggle.textContent = leaderboard.classList.contains("collapsed") ? "\u25C0" : "\u25BC";
    });
  }
  var game = new Game();
  window.__snakeGame = game;   // 供离线版验证 / 调试读取，生产无副作用
  var skinSelector = null;
  var SERVER_URL = "offline://local";   // 离线版不连服务器，参数被忽略
  var hubUser = "";
  var SNAKE_BEST = "snake-best-score";
  var SNAKE_LEN = "snake-best-length";
  var SNAKE_SKIN = "snake-skin";
  function snakeToken() {
    try {
      return localStorage.getItem("__cloud_token") || "";
    } catch (e) {
      return "";
    }
  }
  /* ---- 离线版：所有 /api 走本机 localStorage，不发任何网络请求 ---- */
  var SNAKE_RANK_KEY = "naiwa:offline-snake-rank";
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function offlineNick() {
    try { return (window.NAIWA_NICK && window.NAIWA_NICK()) || "玩家"; } catch (e) { return "玩家"; }
  }
  function snakeApi(url2, method, body) {
    if (url2 === "offline://me") {
      return Promise.resolve({ user: { username: offlineNick(), needBind: false } });
    }
    if (url2 === "offline://snake/score" && (method || "").toUpperCase() === "POST") {
      var all = lsGet(SNAKE_RANK_KEY, []);
      var name = offlineNick();
      var hit = null;
      for (var i = 0; i < all.length; i++) if (all[i].username === name) { hit = all[i]; break; }
      if (!hit) { hit = { username: name, bestScore: 0, bestLength: 0 }; all.push(hit); }
      hit.bestScore = Math.max(Number(hit.bestScore) || 0, Number(body && body.score) || 0);
      hit.bestLength = Math.max(Number(hit.bestLength) || 0, Number(body && body.length) || 0);
      all.sort(function (a, b) { return b.bestScore - a.bestScore; });
      lsSet(SNAKE_RANK_KEY, all.slice(0, 20));
      return Promise.resolve({ ok: true });
    }
    if (url2.indexOf("offline://snake/rank") === 0) {
      return Promise.resolve({ list: lsGet(SNAKE_RANK_KEY, []), total: lsGet(SNAKE_RANK_KEY, []).length });
    }
    return Promise.resolve({});
  }
  function rankEsc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function(c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] || c;
    });
  }
  function renderSnakeRank(list) {
    const rows = (list || []).slice(0, 10);
    const score = (r2) => Number(r2.bestScore || 0).toLocaleString();
    const hud2 = document.getElementById("leaderboardList");
    if (hud2) {
      hud2.innerHTML = rows.length ? rows.map((r2) => `<li><span>${rankEsc(r2.username)}</span><span>${score(r2)}</span></li>`).join("") : "<li><span>\u6682\u65E0\u8BB0\u5F55</span><span>\u2014</span></li>";
    }
    const box = document.getElementById("snakeRankList");
    if (box) {
      box.innerHTML = rows.length ? rows.map((r2) => `<li><b>${rankEsc(r2.username)}</b><span>${score(r2)}</span></li>`).join("") : '<li class="snake-rank-empty">\u8FD8\u6CA1\u6709\u8BB0\u5F55\uFF0C\u5148\u73A9\u4E00\u5C40\u5427</li>';
    }
  }
  function refreshSnakeRank() {
    // 离线版：本机成绩表，玩家 + 机器人都是本机记录
    snakeApi("offline://snake/rank", "GET").then((d) => renderSnakeRank(d.list || [])).catch(() => {});
  }
  var POWER_META = {
    shield: { icon: "\u{1F6E1}\uFE0F", label: "\u62A4\u76FE" },
    speed: { icon: "\u26A1", label: "\u6781\u901F" },
    magnet: { icon: "\u{1F9F2}", label: "\u78C1\u94C1" },
    slow_others: { icon: "\u{1F40C}", label: "\u51CF\u901F" }
  };
  function setPad(visible) {
    if (padLayer) padLayer.classList.toggle("hidden", !visible);
    document.body.classList.toggle("pad-on", visible);
  }
  function renderSkillLights(list) {
    const now = Date.now();
    const active = (list || []).filter((p) => p && Number(p.expiresAt) > now);
    document.querySelectorAll(".pad-skill").forEach((el) => {
      const t = el.dataset.skill || "";
      const hit = active.filter((p) => p.type === t).sort((a, b) => Number(b.expiresAt) - Number(a.expiresAt))[0];
      const sec = hit ? Math.ceil((Number(hit.expiresAt) - now) / 1e3) : 0;
      el.classList.toggle("active", !!hit);
      const lab = el.querySelector(".pad-skill-label");
      if (lab) lab.textContent = (POWER_META[t]?.label || t) + (hit ? " " + sec + "s" : "");
    });
    const ind = document.getElementById("powerUpIndicator");
    const icon = document.getElementById("powerUpIcon");
    const timer = document.getElementById("powerUpTimer");
    if (ind && icon && timer) {
      if (active.length) {
        const top = active.sort((a, b) => Number(b.expiresAt) - Number(a.expiresAt))[0];
        icon.textContent = POWER_META[top.type]?.icon || "\u2728";
        timer.textContent = Math.max(0, Math.ceil((Number(top.expiresAt) - now) / 1e3)) + "s";
        ind.classList.remove("hidden");
      } else {
        ind.classList.add("hidden");
      }
    }
  }
  window.__snakeRenderSkills = renderSkillLights;
  window.__snakeSetPad = setPad;
  game.onPowerUps = renderSkillLights;
  function loadHub() {
    snakeApi("offline://me", "GET").then((d) => {
      hubUser = d.user && d.user.username || "";
      if (hubUser) {
        const inp = document.getElementById("playerNameInput");
        if (inp) {
          inp.value = hubUser;
          inp.readOnly = true;
          inp.title = "\u79BB\u7EBF\u7248 \u00B7 \u8FDB\u5EA6\u5B58\u5728\u672C\u673A";
        }
        const badge = document.getElementById("hubUserBadge");
        if (badge) badge.textContent = "\u{1F464} " + hubUser;
      }
    }).catch(() => {
    });
    const bestEl = document.getElementById("snakeBest");
    if (bestEl) {
      const b = Number(localStorage.getItem(SNAKE_BEST) || 0);
      if (b > 0) bestEl.textContent = "\u672C\u673A\u5386\u53F2\u6700\u9AD8 " + b + " \u5206";
    }
    refreshSnakeRank();
  }
  var isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) || navigator.maxTouchPoints > 0 && window.innerWidth < 900;
  if (isMobile) {
    document.body.classList.add("is-touch");
  }
  window.addEventListener("DOMContentLoaded", () => {
    skinSelector = new SkinSelector();
    try {
      const raw = localStorage.getItem(SNAKE_SKIN);
      if (raw && skinSelector) skinSelector.setSkin(JSON.parse(raw));
    } catch (e) {
    }
    loadHub();
    const back = document.getElementById("backToHub");
    if (back) back.addEventListener("click", () => {
      location.href = "./";
    });
  });
  playButton.addEventListener("click", startGame);
  playerNameInput.addEventListener("keypress", (e) => {
    if (e.key === "Enter") startGame();
  });
  playAgainButton.addEventListener("click", () => {
    const playerName = hubUser || playerNameInput.value.trim() || `Player${Math.floor(Math.random() * 1e3)}`;
    const skin = skinSelector?.getSkin();
    try {
      if (skin) localStorage.setItem(SNAKE_SKIN, JSON.stringify(skin));
    } catch (e) {
    }
    deathScreen.classList.add("hidden");
    hud.classList.remove("hidden");
    game.respawn(playerName, skin);
  });
  fullscreenBtn.addEventListener("click", toggleFullscreen);
  async function startGame() {
    const playerName = hubUser || playerNameInput.value.trim() || `Player${Math.floor(Math.random() * 1e3)}`;
    const skin = skinSelector?.getSkin();
    try {
      if (skin) localStorage.setItem(SNAKE_SKIN, JSON.stringify(skin));
    } catch (e) {
    }
    loadingOverlay.classList.remove("hidden");
    menuScreen.classList.add("hidden");
    try {
      await game.connect(SERVER_URL);
      game.joinGame(playerName, skin);
      loadingOverlay.classList.add("hidden");
      hud.classList.remove("hidden");
      game.start();
      setPad(true);
      refreshSnakeRank();
    } catch (error) {
      console.error("Failed to connect:", error);
      loadingOverlay.classList.add("hidden");
      menuScreen.classList.remove("hidden");
      const err = document.getElementById("connectError");
      if (err) err.classList.remove("hidden");
    }
  }
  game.onDeath = (score, length) => {
    setPad(false);
    hud.classList.add("hidden");
    deathScreen.classList.remove("hidden");
    finalScore.textContent = score.toString();
    finalLength.textContent = length.toString();
    try {
      if (score > Number(localStorage.getItem(SNAKE_BEST) || 0)) {
        localStorage.setItem(SNAKE_BEST, String(score));
        localStorage.setItem(SNAKE_LEN, String(length));
      }
    } catch (e) {
    }
    const bestEl = document.getElementById("snakeBest");
    if (bestEl) {
      const b = Math.max(score, Number(localStorage.getItem(SNAKE_BEST) || 0));
      bestEl.textContent = "\u672C\u673A\u5386\u53F2\u6700\u9AD8 " + b + " \u5206";
    }
    // 离线版：写进本机成绩表，同时记一份到主页的「本机成绩」
    snakeApi("offline://snake/score", "POST", { score, length, skin: skinSelector?.getSkin() })
      .then(refreshSnakeRank).catch(() => {});
    try { window.NAIWA_LOCAL_SCORE && window.NAIWA_LOCAL_SCORE("贪吃皮", score, "长度 " + length); } catch (e) {}
  };
  game.onRespawn = () => {
    deathScreen.classList.add("hidden");
    hud.classList.remove("hidden");
    setPad(true);
  };
  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(console.error);
      fullscreenBtn.textContent = "\u26F6";
    } else {
      document.exitFullscreen().catch(console.error);
      fullscreenBtn.textContent = "\u26F6";
    }
  }
  document.addEventListener("touchmove", (e) => {
    e.preventDefault();
  }, { passive: false });
  window.addEventListener("load", () => {
    playerNameInput.focus();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      game.pause();
    } else {
      game.resume();
    }
  });
  console.log("\u{1F40D} Snake.io Client initialized");
  (function setupMobileUX() {
    const stick = document.getElementById("floatStick");
    const knob = document.getElementById("floatKnob");
    const err = document.getElementById("connectError");
    if (err) {
      err.addEventListener("click", () => {
        err.classList.add("hidden");
        startGame();
      });
    }
    document.addEventListener("gesturestart", (e) => e.preventDefault());
    document.addEventListener("contextmenu", (e) => {
      if (document.body.classList.contains("pad-on")) e.preventDefault();
    });
    let lastTap = 0;
    document.addEventListener("touchend", (e) => {
      const now = Date.now();
      if (now - lastTap < 300) e.preventDefault();
      lastTap = now;
    }, { passive: false });
    if (!stick || !knob) return;
    let pid = null;
    const R = 56;
    const uiSel = "button, a, input, select, textarea, .screen, #hud, #padLayer, #floatStick, .hub-topbar";
    function down(e) {
      if (!document.body.classList.contains("pad-on")) return;
      const t = e.target;
      if (t.closest && t.closest(uiSel)) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      pid = e.pointerId;
      stick.style.left = e.clientX + "px";
      stick.style.top = e.clientY + "px";
      knob.style.transform = "translate(-50%, -50%)";
      stick.classList.add("show");
    }
    function move(e) {
      if (pid !== e.pointerId) return;
      const ox = parseFloat(stick.style.left) || e.clientX;
      const oy = parseFloat(stick.style.top) || e.clientY;
      let dx = e.clientX - ox, dy = e.clientY - oy;
      const d = Math.hypot(dx, dy);
      if (d > R) {
        dx = dx / d * R;
        dy = dy / d * R;
      }
      knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    }
    function up(e) {
      if (pid !== e.pointerId) return;
      pid = null;
      stick.classList.remove("show");
    }
    document.addEventListener("pointerdown", down);
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", up);
    document.addEventListener("pointercancel", up);
    const tip = document.getElementById("orientTip");
    if (tip) {
      const portrait = window.matchMedia("(orientation: portrait)");
      const maybe = () => {
        if (portrait.matches && window.innerHeight > 640 && document.body.classList.contains("pad-on")) {
          tip.classList.add("show");
          setTimeout(() => tip.classList.remove("show"), 3200);
        }
      };
      window.addEventListener("orientationchange", () => setTimeout(maybe, 400));
      setTimeout(maybe, 1200);
    }
  })();
})();
